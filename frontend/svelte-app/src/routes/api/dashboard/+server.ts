import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadDashboardData } from '$lib/server/api/dashboard';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.session?.tenantId) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}
	const payload = await loadDashboardData({
		userId: locals.session.userId,
		accessToken: locals.session.accessToken,
		correlationId: locals.correlationId
	});
	return json(payload);
};
