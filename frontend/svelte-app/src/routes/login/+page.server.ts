import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { loginInputSchema } from '$lib/schemas/auth.schema';
import { loginUser, selectTenant } from '$lib/server/api/auth';
import { ApiError } from '$lib/server/api/client';
import { setAuthCookies, validateRedirectTo } from '$lib/server/session';

export const load: PageServerLoad = ({ locals, url }) => {
	const redirectTo = validateRedirectTo(url.searchParams.get('redirectTo'));
	if (locals.session?.tenantId) {
		throw redirect(303, redirectTo);
	}
	if (locals.session) {
		throw redirect(303, `/select-tenant?redirectTo=${encodeURIComponent(redirectTo)}`);
	}
	return { redirectTo };
};

export const actions: Actions = {
	default: async ({ request, cookies, locals, url }) => {
		const formData = await request.formData();
		const email = String(formData.get('email') ?? '').trim();
		const password = String(formData.get('password') ?? '');
		const redirectTo = validateRedirectTo(
			String(formData.get('redirectTo') ?? url.searchParams.get('redirectTo') ?? '/dashboard')
		);

		const parsed = loginInputSchema.safeParse({ email, password });
		if (!parsed.success) {
			return fail(400, {
				email,
				error: parsed.error.issues[0]?.message ?? 'Invalid login details.'
			});
		}

		try {
			const res = await loginUser(parsed.data, locals.correlationId);
			setAuthCookies(cookies, {
				accessToken: res.accessToken,
				email: parsed.data.email,
				tenants: res.tenants
			});

			if (res.tenants.length === 0) {
				throw redirect(303, '/onboarding');
			}

			if (res.tenants.length === 1 && res.tenants[0]) {
				const selected = await selectTenant(
					res.tenants[0].id,
					res.accessToken,
					locals.correlationId
				);
				setAuthCookies(cookies, {
					accessToken: selected.accessToken,
					refreshToken: selected.refreshToken,
					email: parsed.data.email,
					tenants: res.tenants
				});
				throw redirect(303, redirectTo);
			}

			throw redirect(303, `/select-tenant?redirectTo=${encodeURIComponent(redirectTo)}`);
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, {
					email,
					error: err.message
				});
			}
			throw err;
		}
	}
};
