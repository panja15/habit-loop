import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { selectTenantInputSchema } from '$lib/schemas/auth.schema';
import { selectTenant } from '$lib/server/api/auth';
import { ApiError } from '$lib/server/api/client';
import { setAuthCookies, validateRedirectTo } from '$lib/server/session';

export const load: PageServerLoad = ({ locals, url }) => {
	if (!locals.session) {
		throw redirect(303, '/login');
	}
	const redirectTo = validateRedirectTo(url.searchParams.get('redirectTo'));
	const tenants = locals.session.tenants ?? [];
	if (tenants.length === 0 && !locals.session.tenantId) {
		throw redirect(303, '/onboarding');
	}
	return {
		tenants,
		activeTenantId: locals.session.tenantId,
		redirectTo
	};
};

export const actions: Actions = {
	default: async ({ request, locals, cookies, url }) => {
		if (!locals.session) {
			throw redirect(303, '/login');
		}

		const formData = await request.formData();
		const tenantId = String(formData.get('tenantId') ?? '');
		const redirectTo = validateRedirectTo(
			String(formData.get('redirectTo') ?? url.searchParams.get('redirectTo') ?? '/dashboard')
		);

		const parsed = selectTenantInputSchema.safeParse({ tenantId });
		if (!parsed.success) {
			return fail(400, {
				error: 'Please choose a valid workspace.'
			});
		}

		try {
			const res = await selectTenant(
				parsed.data.tenantId,
				locals.session.accessToken,
				locals.correlationId
			);
			setAuthCookies(cookies, {
				accessToken: res.accessToken,
				refreshToken: res.refreshToken
			});
			throw redirect(303, redirectTo);
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, {
					error: err.message
				});
			}
			throw err;
		}
	}
};
