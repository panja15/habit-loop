import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listChallenges } from '$lib/server/api/challenges';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	const tabParam = url.searchParams.get('tab');
	const tab = tabParam === 'public' || tabParam === 'mine' ? tabParam : 'tenant';
	const challenges = await listChallenges(locals.session.accessToken, locals.correlationId);

	const filtered = challenges.filter((c) => {
		if (tab === 'public') return c.visibility === 'public';
		if (tab === 'mine') return c.isJoined === true || c.createdBy === locals.session?.userId;
		return true;
	});

	return { challenges: filtered, tab };
};
