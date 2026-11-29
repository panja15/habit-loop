import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { listActivities } from '$lib/server/api/activities';
import { joinChallenge, listChallenges } from '$lib/server/api/challenges';
import { ApiError } from '$lib/server/api/client';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	const tabParam = url.searchParams.get('tab');
	const tab = tabParam === 'public' || tabParam === 'mine' ? tabParam : 'tenant';
	try {
		const [challengesRes, activitiesRes] = await Promise.allSettled([
			listChallenges(locals.session.accessToken, locals.correlationId),
			listActivities(locals.session.accessToken, { status: 'active', limit: 20 }, locals.correlationId)
		]);

		if (challengesRes.status === 'rejected') {
			throw challengesRes.reason;
		}

		const challenges = challengesRes.value;
		const activities = activitiesRes.status === 'fulfilled' ? activitiesRes.value.items : [];

		const filtered = challenges.filter((c) => {
			if (tab === 'public') return c.visibility === 'public';
			if (tab === 'mine') {
				return (
					c.isJoined === true ||
					c.createdBy === locals.session?.userId ||
					c.creatorUserId === locals.session?.userId
				);
			}
			return true;
		});

		return { challenges: filtered, activities, tab, unavailable: false };
	} catch (err) {
		const status = err instanceof ApiError ? err.status : 500;
		console.error('[challenges.load] Failed to load challenges', {
			status,
			correlationId: locals.correlationId,
			message: err instanceof Error ? err.message : String(err)
		});
		return {
			challenges: [],
			activities: [],
			tab,
			unavailable: true
		};
	}
};

export const actions: Actions = {
	join: async ({ request, locals }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const challengeId = String(formData.get('challengeId') ?? '');
		const activityId = String(formData.get('activityId') ?? '');
		if (!challengeId || !activityId) {
			return fail(400, { error: 'Please select a habit to link to this challenge.' });
		}
		try {
			await joinChallenge(challengeId, activityId, locals.session.accessToken, locals.correlationId);
			return { successMessage: 'Joined challenge.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	}
};
