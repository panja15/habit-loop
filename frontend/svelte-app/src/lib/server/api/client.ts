import { z } from 'zod';
import { refreshResponseSchema, type RefreshResponse } from '$lib/schemas/auth.schema';

export class ApiError extends Error {
	readonly status: number;
	readonly code: string;
	readonly details?: unknown;
	readonly retryAfter?: string;

	constructor(opts: {
		status: number;
		code: string;
		message: string;
		details?: unknown;
		retryAfter?: string;
	}) {
		super(opts.message);
		this.name = 'ApiError';
		this.status = opts.status;
		this.code = opts.code;
		this.details = opts.details;
		this.retryAfter = opts.retryAfter;
	}
}

export function getGatewayBaseUrl(): string {
	return (process.env.API_GATEWAY_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
}

export function mapErrorMessage(status: number, code: string, rawMessage?: string): string {
	if (code === 'RECOMMENDATION_OUTDATED') {
		return 'This recommendation is outdated because the activity changed. Refresh recommendations before applying.';
	}
	switch (status) {
		case 400:
		case 422:
			return rawMessage && rawMessage.length > 0
				? rawMessage
				: 'Please check the submitted fields and try again.';
		case 401:
			return rawMessage && rawMessage.length > 0
				? rawMessage
				: 'Your session has expired. Please sign in again.';
		case 403:
			return 'You do not have permission to perform this action.';
		case 404:
			return rawMessage && rawMessage.length > 0 ? rawMessage : 'The requested resource was not found.';
		case 409:
			return rawMessage && rawMessage.length > 0
				? rawMessage
				: 'This action conflicts with the current state.';
		case 429:
			return 'Too many requests right now. Please wait a moment and try again.';
		case 502:
		case 503:
		case 504:
			return 'The backend service is temporarily unavailable. Please try again shortly.';
		default:
			return rawMessage && rawMessage.length > 0 ? rawMessage : 'An unexpected error occurred.';
	}
}

const errorEnvelopeSchema = z.object({
	message: z.string().optional(),
	error: z
		.union([
			z.string(),
			z.object({
				code: z.string().optional(),
				message: z.string().optional(),
				details: z.unknown().optional()
			})
		])
		.optional(),
	code: z.string().optional(),
	details: z.unknown().optional()
});

function parseErrorPayload(
	status: number,
	body: unknown,
	retryAfter?: string
): ApiError {
	const parsed = errorEnvelopeSchema.safeParse(body);
	if (!parsed.success) {
		return new ApiError({
			status,
			code: `HTTP_${status}`,
			message: mapErrorMessage(status, `HTTP_${status}`),
			retryAfter
		});
	}

	const data = parsed.data;
	let code = data.code ?? `HTTP_${status}`;
	let rawMessage = data.message;
	let details = data.details;

	if (typeof data.error === 'string') {
		rawMessage = rawMessage ?? data.error;
	} else if (data.error && typeof data.error === 'object') {
		code = data.error.code ?? code;
		rawMessage = data.error.message ?? rawMessage;
		details = data.error.details ?? details;
	}

	return new ApiError({
		status,
		code,
		message: mapErrorMessage(status, code, rawMessage),
		details,
		retryAfter
	});
}

export interface GatewayRequestOptions<T> {
	path: string;
	method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	body?: unknown;
	accessToken?: string;
	correlationId?: string;
	timeoutMs?: number;
	schema: z.ZodType<T, z.ZodTypeDef, unknown>;
	fetchImpl?: typeof fetch;
}

export async function gatewayFetch<T>(opts: GatewayRequestOptions<T>): Promise<T> {
	const baseUrl = getGatewayBaseUrl();
	const url = `${baseUrl}${opts.path.startsWith('/') ? opts.path : `/${opts.path}`}`;
	const headers = new Headers();
	headers.set('Accept', 'application/json');
	if (opts.correlationId) {
		headers.set('X-Correlation-ID', opts.correlationId);
	}
	if (opts.accessToken) {
		headers.set('Authorization', `Bearer ${opts.accessToken}`);
	}
	if (opts.body !== undefined) {
		headers.set('Content-Type', 'application/json');
	}

	const fetcher = opts.fetchImpl ?? fetch;
	let response: Response;
	try {
		response = await fetcher(url, {
			method: opts.method ?? 'GET',
			headers,
			body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
			signal: AbortSignal.timeout(opts.timeoutMs ?? 8000)
		});
	} catch (err) {
		const isTimeout = err instanceof Error && err.name === 'TimeoutError';
		throw new ApiError({
			status: 503,
			code: isTimeout ? 'GATEWAY_TIMEOUT' : 'GATEWAY_UNREACHABLE',
			message: isTimeout
				? 'Request timed out waiting for the backend.'
				: 'Unable to reach the HabitLoop backend.'
		});
	}

	const retryAfter = response.headers.get('retry-after') ?? undefined;
	const text = await response.text();
	let jsonBody: unknown = undefined;
	if (text.length > 0) {
		try {
			jsonBody = JSON.parse(text);
		} catch {
			jsonBody = { message: text };
		}
	}

	if (!response.ok) {
		console.error('[gatewayFetch]', {
			method: opts.method ?? 'GET',
			path: opts.path,
			status: response.status,
			correlationId: opts.correlationId
		});
		throw parseErrorPayload(response.status, jsonBody, retryAfter);
	}

	const validated = opts.schema.safeParse(jsonBody);
	if (!validated.success) {
		throw new ApiError({
			status: 502,
			code: 'INVALID_UPSTREAM_RESPONSE',
			message: 'Received an unexpected response format from the server.',
			details: validated.error.flatten()
		});
	}

	return validated.data;
}

const inflightRefreshes = new Map<string, Promise<RefreshResponse>>();

export function singleFlightRefresh(
	refreshToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<RefreshResponse> {
	const existing = inflightRefreshes.get(refreshToken);
	if (existing) {
		return existing;
	}

	const promise = gatewayFetch({
		path: '/api/v1/auth/refresh',
		method: 'POST',
		body: { refreshToken },
		correlationId,
		schema: refreshResponseSchema,
		fetchImpl
	}).finally(() => {
		inflightRefreshes.delete(refreshToken);
	});

	inflightRefreshes.set(refreshToken, promise);
	return promise;
}
