import { z } from 'zod';
import {
	loginResponseSchema,
	registerResponseSchema,
	selectTenantResponseSchema,
	type LoginInput,
	type LoginResponse,
	type RegisterInput,
	type RegisterResponse,
	type SelectTenantResponse
} from '$lib/schemas/auth.schema';
import { gatewayFetch } from './client';

export function registerUser(
	input: RegisterInput,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<RegisterResponse> {
	return gatewayFetch({
		path: '/api/v1/auth/register',
		method: 'POST',
		body: input,
		correlationId,
		schema: registerResponseSchema,
		fetchImpl
	});
}

export function loginUser(
	input: LoginInput,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<LoginResponse> {
	return gatewayFetch({
		path: '/api/v1/auth/login',
		method: 'POST',
		body: input,
		correlationId,
		schema: loginResponseSchema,
		fetchImpl
	});
}

export function selectTenant(
	tenantId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<SelectTenantResponse> {
	return gatewayFetch({
		path: '/api/v1/auth/select-tenant',
		method: 'POST',
		body: { tenantId },
		accessToken,
		correlationId,
		schema: selectTenantResponseSchema,
		fetchImpl
	});
}

const logoutResponseSchema = z
	.object({
		message: z.string().optional(),
		status: z.string().optional()
	})
	.optional();

export async function logoutUser(
	refreshToken: string,
	accessToken?: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<void> {
	await gatewayFetch({
		path: '/api/v1/auth/logout',
		method: 'POST',
		body: { refreshToken },
		accessToken,
		correlationId,
		schema: logoutResponseSchema,
		fetchImpl
	});
}
