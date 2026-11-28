import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { acceptTenantInvite, listTenants } from '$lib/server/api/tenants';
import { ApiError } from '$lib/server/api/client';
import { setAuthCookies } from '$lib/server/session';

export const load: PageServerLoad = ({ locals, url }) => {
	const token = url.searchParams.get('token') ?? '';
	if (!locals.session) {
		const nextUrl = token ? `/workspaces/join?token=${encodeURIComponent(token)}` : '/workspaces/join';
		throw redirect(303, `/login?redirectTo=${encodeURIComponent(nextUrl)}`);
	}
	return { token };
};

export const actions: Actions = {
	default: async ({ request, locals, cookies }) => {
		if (!locals.session) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const token = String(formData.get('token') ?? '').trim();

		if (!token) {
			return fail(400, { token, error: 'Invite token is required.' });
		}

		try {
			const res = await acceptTenantInvite(
				token,
				locals.session.accessToken,
				locals.correlationId
			);
			const tenants = await listTenants(res.accessToken, locals.correlationId).catch(() => [
				...(locals.session?.tenants ?? []),
				res.tenant
			]);
			setAuthCookies(cookies, {
				accessToken: res.accessToken,
				refreshToken: res.refreshToken,
				tenants
			});
			throw redirect(303, '/dashboard');
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, {
					token,
					error: err.message
				});
			}
			throw err;
		}
	}
};
