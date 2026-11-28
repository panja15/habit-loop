import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createTenantInputSchema } from '$lib/schemas/tenant.schema';
import { createTenant, listTenants } from '$lib/server/api/tenants';
import { ApiError } from '$lib/server/api/client';
import { setAuthCookies } from '$lib/server/session';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.session) {
		throw redirect(303, '/login');
	}
	return {};
};

export const actions: Actions = {
	default: async ({ request, locals, cookies }) => {
		if (!locals.session) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const name = String(formData.get('name') ?? '').trim();

		const parsed = createTenantInputSchema.safeParse({ name });
		if (!parsed.success) {
			return fail(400, {
				name,
				error: parsed.error.issues[0]?.message ?? 'Workspace name is required.'
			});
		}

		try {
			const res = await createTenant(
				parsed.data.name,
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
					name,
					error: err.message
				});
			}
			throw err;
		}
	}
};
