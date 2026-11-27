import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listActivities } from '$lib/server/api/activities';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	const statusParam = url.searchParams.get('status');
	const status = statusParam === 'archived' ? 'archived' : 'active';
	const page = Math.max(1, Number(url.searchParams.get('page') ?? '1') || 1);

	const res = await listActivities(
		locals.session.accessToken,
		{ status, page, limit: 20 },
		locals.correlationId
	);

	return {
		activities: res.items,
		pagination: res.pagination ?? { total: res.items.length, page, limit: 20, totalPages: 1 },
		status
	};
};
