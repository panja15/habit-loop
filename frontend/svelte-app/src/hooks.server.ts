import { randomBytes, randomUUID } from 'node:crypto';
import { redirect, type Handle } from '@sveltejs/kit';
import { singleFlightRefresh } from '$lib/server/api/client';
import {
	clearAuthCookies,
	decodeJwtPayload,
	getSessionFromCookies,
	isTokenExpiringSoon,
	setAuthCookies
} from '$lib/server/session';

const PUBLIC_PATHS = new Set(['/health', '/login', '/register', '/logout', '/gallery']);

function isPublicPath(pathname: string): boolean {
	if (PUBLIC_PATHS.has(pathname)) {
		return true;
	}
	return pathname.startsWith('/_app/');
}

function buildCsp(nonce: string): string {
	const assetsOrigin = process.env.ASSETS_BASE_URL ? new URL(process.env.ASSETS_BASE_URL).origin : '';
	const scriptSrc = ["'self'", `'nonce-${nonce}'`, assetsOrigin].filter(Boolean).join(' ');
	const styleSrc = ["'self'", "'unsafe-inline'", assetsOrigin].filter(Boolean).join(' ');
	const imgSrc = ["'self'", 'data:', assetsOrigin].filter(Boolean).join(' ');
	return [
		"default-src 'self'",
		`script-src ${scriptSrc}`,
		`style-src ${styleSrc}`,
		`img-src ${imgSrc}`,
		"connect-src 'self'",
		"font-src 'self' data:",
		"object-src 'none'",
		"base-uri 'self'",
		"form-action 'self'",
		"frame-ancestors 'none'"
	].join('; ');
}

export const handle: Handle = async ({ event, resolve }) => {
	const correlationId = event.request.headers.get('x-correlation-id') ?? randomUUID();
	const nonce = randomBytes(16).toString('base64');
	event.locals.correlationId = correlationId;
	event.locals.nonce = nonce;

	let session = getSessionFromCookies(event.cookies);

	if (session && session.refreshToken && isTokenExpiringSoon(session.accessToken)) {
		try {
			const refreshed = await singleFlightRefresh(session.refreshToken, correlationId);
			const nextPayload = decodeJwtPayload(refreshed.accessToken);
			setAuthCookies(event.cookies, {
				accessToken: refreshed.accessToken,
				refreshToken: refreshed.refreshToken
			});
			session = {
				...session,
				accessToken: refreshed.accessToken,
				refreshToken: refreshed.refreshToken,
				tenantId: nextPayload?.tenantId ?? session.tenantId,
				role: nextPayload?.role ?? session.role
			};
		} catch {
			clearAuthCookies(event.cookies);
			session = null;
		}
	}

	event.locals.session = session;

	const { pathname, search } = event.url;
	if (!isPublicPath(pathname)) {
		if (!session) {
			if (pathname.startsWith('/api/')) {
				return new Response(JSON.stringify({ error: 'Unauthorized' }), {
					status: 401,
					headers: { 'content-type': 'application/json' }
				});
			}
			const redirectTo = encodeURIComponent(`${pathname}${search}`);
			throw redirect(303, `/login?redirectTo=${redirectTo}`);
		}

		const allowsPreTenant =
			pathname === '/select-tenant' ||
			pathname === '/workspaces/new' ||
			pathname === '/workspaces/join' ||
			pathname === '/onboarding';

		if (!session.tenantId && !allowsPreTenant) {
			if (pathname.startsWith('/api/')) {
				return new Response(JSON.stringify({ error: 'Tenant selection required' }), {
					status: 403,
					headers: { 'content-type': 'application/json' }
				});
			}
			const redirectTo = encodeURIComponent(`${pathname}${search}`);
			throw redirect(303, `/select-tenant?redirectTo=${redirectTo}`);
		}
	}

	const response = await resolve(event, {
		transformPageChunk: ({ html }) =>
			html
				.replaceAll('%sveltekit.nonce%', nonce)
				.replace(/<script(?![^>]*\bnonce=)/gi, `<script nonce="${nonce}"`)
	});

	response.headers.set('X-Correlation-ID', correlationId);
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	response.headers.set('Content-Security-Policy', buildCsp(nonce));

	return response;
};
