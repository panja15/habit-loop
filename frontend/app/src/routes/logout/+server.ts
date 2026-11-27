import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logoutUser } from '$lib/server/api/auth';
import { clearAuthCookies } from '$lib/server/session';

export const POST: RequestHandler = async ({ locals, cookies }) => {
	const refreshToken = locals.session?.refreshToken;
	if (refreshToken) {
		try {
			await logoutUser(refreshToken, locals.session?.accessToken, locals.correlationId);
		} catch {
			// Clear local cookies even if upstream logout fails
		}
	}
	clearAuthCookies(cookies);
	throw redirect(303, '/login');
};
