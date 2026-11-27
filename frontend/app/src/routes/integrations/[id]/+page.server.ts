import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createIntegrationLinkInputSchema } from '$lib/schemas/integration.schema';
import { listActivities } from '$lib/server/api/activities';
import { ApiError } from '$lib/server/api/client';
import {
	createIntegrationLink,
	deleteIntegrationLink,
	getIntegration,
	listIntegrationEvents,
	listIntegrationLinks,
	revokeIntegration,
	rotateIntegrationSecret
} from '$lib/server/api/integrations';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	try {
		const [integration, linksRes, eventsRes, activitiesRes] = await Promise.allSettled([
			getIntegration(params.id, locals.session.accessToken, locals.correlationId),
			listIntegrationLinks(params.id, locals.session.accessToken, locals.correlationId),
			listIntegrationEvents(params.id, locals.session.accessToken, locals.correlationId),
			listActivities(locals.session.accessToken, { status: 'active', limit: 20 }, locals.correlationId)
		]);

		if (integration.status === 'rejected') {
			const reason = integration.reason;
			if (reason instanceof ApiError && reason.status === 404) {
				throw error(404, 'Integration not found');
			}
			throw reason;
		}

		return {
			integration: integration.value,
			links: linksRes.status === 'fulfilled' ? linksRes.value : [],
			events: eventsRes.status === 'fulfilled' ? eventsRes.value : [],
			activities: activitiesRes.status === 'fulfilled' ? activitiesRes.value.items : []
		};
	} catch (err) {
		if (err instanceof ApiError && err.status === 404) {
			throw error(404, 'Integration not found');
		}
		throw err;
	}
};

export const actions: Actions = {
	rotateSecret: async ({ locals, params }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		try {
			const secret = await rotateIntegrationSecret(
				params.id,
				locals.session.accessToken,
				locals.correlationId
			);
			return { rotatedSecret: secret };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	revoke: async ({ locals, params }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		try {
			await revokeIntegration(params.id, locals.session.accessToken, locals.correlationId);
			throw redirect(303, '/integrations');
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	addLink: async ({ request, locals, params }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const activityId = String(formData.get('activityId') ?? '');
		const externalAccountId = String(formData.get('externalAccountId') ?? '').trim();
		const eventType = String(formData.get('eventType') ?? '').trim();

		const parsed = createIntegrationLinkInputSchema.safeParse({
			activityId,
			externalAccountId,
			eventType
		});
		if (!parsed.success) {
			return fail(400, { error: parsed.error.issues[0]?.message ?? 'Invalid link parameters.' });
		}

		try {
			await createIntegrationLink(
				params.id,
				parsed.data,
				locals.session.accessToken,
				locals.correlationId
			);
			return { successMessage: 'Activity link created.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	deleteLink: async ({ request, locals, params }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const linkId = String(formData.get('linkId') ?? '');
		if (!linkId) return fail(400, { error: 'Link ID required.' });
		try {
			await deleteIntegrationLink(
				params.id,
				linkId,
				locals.session.accessToken,
				locals.correlationId
			);
			return { successMessage: 'Link removed.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	}
};
