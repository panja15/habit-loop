import type { Cookies } from '@sveltejs/kit';
import { z } from 'zod';
import { roleSchema, tenantSummarySchema, type Role, type TenantSummary } from '$lib/schemas/auth.schema';

export const ACCESS_COOKIE = 'hl_access';
export const REFRESH_COOKIE = 'hl_refresh';
export const TENANTS_COOKIE = 'hl_tenants';
export const EMAIL_COOKIE = 'hl_email';

const jwtPayloadSchema = z.object({
	sub: z.string().min(1),
	tenantId: z.string().nullable().optional(),
	role: roleSchema.nullable().optional(),
	exp: z.number().optional()
});

function isCookieSecure(): boolean {
	return process.env.COOKIE_SECURE === 'true';
}

function baseCookieOptions(maxAgeSeconds: number) {
	return {
		path: '/',
		httpOnly: true,
		sameSite: 'lax' as const,
		secure: isCookieSecure(),
		maxAge: maxAgeSeconds
	};
}

export function decodeJwtPayload(token: string): {
	sub: string;
	tenantId: string | null;
	role: Role | null;
	exp: number | null;
} | null {
	const parts = token.split('.');
	if (parts.length !== 3) {
		return null;
	}
	const payloadSegment = parts[1];
	if (!payloadSegment) {
		return null;
	}
	try {
		const base64 = payloadSegment.replace(/-/g, '+').replace(/_/g, '/');
		const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
		const json = Buffer.from(padded, 'base64').toString('utf8');
		const parsed = jwtPayloadSchema.safeParse(JSON.parse(json));
		if (!parsed.success) {
			return null;
		}
		return {
			sub: parsed.data.sub,
			tenantId: parsed.data.tenantId ?? null,
			role: parsed.data.role ?? null,
			exp: parsed.data.exp ?? null
		};
	} catch {
		return null;
	}
}

export function isTokenExpiringSoon(token: string, bufferSeconds = 30): boolean {
	const payload = decodeJwtPayload(token);
	if (!payload || payload.exp === null) {
		return true;
	}
	const nowSeconds = Math.floor(Date.now() / 1000);
	return payload.exp - nowSeconds <= bufferSeconds;
}

export function getSessionFromCookies(cookies: Cookies): App.Locals['session'] {
	const accessToken = cookies.get(ACCESS_COOKIE);
	const refreshToken = cookies.get(REFRESH_COOKIE) ?? null;
	const email = cookies.get(EMAIL_COOKIE);
	const rawTenants = cookies.get(TENANTS_COOKIE);

	let tenants: TenantSummary[] | undefined;
	if (rawTenants) {
		try {
			const parsed = z.array(tenantSummarySchema).safeParse(JSON.parse(rawTenants));
			if (parsed.success) {
				tenants = parsed.data;
			}
		} catch {
			// Ignore malformed tenants cookie
		}
	}

	if (!accessToken) {
		return null;
	}

	const payload = decodeJwtPayload(accessToken);
	if (!payload) {
		return null;
	}

	return {
		userId: payload.sub,
		email,
		tenantId: payload.tenantId,
		role: payload.role,
		tenants,
		accessToken,
		refreshToken
	};
}

export function setAuthCookies(
	cookies: Cookies,
	opts: {
		accessToken: string;
		refreshToken?: string | null;
		email?: string;
		tenants?: TenantSummary[];
	}
): void {
	cookies.set(ACCESS_COOKIE, opts.accessToken, baseCookieOptions(60 * 60));
	if (opts.refreshToken !== undefined) {
		if (opts.refreshToken) {
			cookies.set(REFRESH_COOKIE, opts.refreshToken, baseCookieOptions(60 * 60 * 24 * 7));
		} else {
			cookies.delete(REFRESH_COOKIE, { path: '/' });
		}
	}
	if (opts.email !== undefined) {
		cookies.set(EMAIL_COOKIE, opts.email, baseCookieOptions(60 * 60 * 24 * 7));
	}
	if (opts.tenants !== undefined) {
		cookies.set(TENANTS_COOKIE, JSON.stringify(opts.tenants), baseCookieOptions(60 * 60 * 24));
	}
}

export function clearAuthCookies(cookies: Cookies): void {
	cookies.delete(ACCESS_COOKIE, { path: '/' });
	cookies.delete(REFRESH_COOKIE, { path: '/' });
	cookies.delete(TENANTS_COOKIE, { path: '/' });
	cookies.delete(EMAIL_COOKIE, { path: '/' });
}

export function validateRedirectTo(raw: string | null | undefined, fallback = '/dashboard'): string {
	if (!raw) {
		return fallback;
	}
	const trimmed = raw.trim();
	if (
		trimmed.length === 0 ||
		!trimmed.startsWith('/') ||
		trimmed.startsWith('//') ||
		trimmed.startsWith('/\\') ||
		trimmed.includes('\r') ||
		trimmed.includes('\n')
	) {
		return fallback;
	}
	return trimmed;
}
