import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createIntegrationInputSchema } from '$lib/schemas/integration.schema';
import { ApiError } from '$lib/server/api/client';
import { createIntegration, listIntegrations } from '$lib/server/api/integrations';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	const statusParam = url.searchParams.get('status');
	const status =
		statusParam === 'active' || statusParam === 'inactive' || statusParam === 'revoked'
			? statusParam
			: undefined;
	const integrations = await listIntegrations(
		locals.session.accessToken,
		status,
		locals.correlationId
	);
	return { integrations, status: status ?? 'all' };
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const provider = String(formData.get('provider') ?? 'mock');
		const name = String(formData.get('name') ?? '').trim();

		const parsed = createIntegrationInputSchema.safeParse({ provider, name });
		if (!parsed.success) {
			return fail(400, {
				error: parsed.error.issues[0]?.message ?? 'Invalid integration fields.'
			});
		}

		try {
			const created = await createIntegration(
				parsed.data,
				locals.session.accessToken,
				locals.correlationId
			);
			return {
				createdIntegration: created,
				oneTimeSecret: created.secret ?? created.webhookSecret ?? null
			};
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
