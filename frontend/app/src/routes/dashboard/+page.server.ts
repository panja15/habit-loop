import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { logActivity } from '$lib/server/api/activities';
import { ApiError } from '$lib/server/api/client';
import { loadDashboardData } from '$lib/server/api/dashboard';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	const dashboard = await loadDashboardData({
		userId: locals.session.userId,
		accessToken: locals.session.accessToken,
		correlationId: locals.correlationId
	});
	return { dashboard };
};

export const actions: Actions = {
	log: async ({ request, locals }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const activityId = String(formData.get('activityId') ?? '');
		const statusRaw = String(formData.get('status') ?? 'completed');
		const status = statusRaw === 'missed' ? 'missed' : 'completed';

		if (!activityId) {
			return fail(400, { error: 'Activity is required.' });
		}

		try {
			await logActivity(
				activityId,
				{ status, occurredAt: new Date().toISOString() },
				locals.session.accessToken,
				locals.correlationId
			);
			return { logged: true, activityId, status };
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
