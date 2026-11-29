import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { listActivities } from '$lib/server/api/activities';
import { getChallengeLeaderboard } from '$lib/server/api/analytics';
import {
	getChallenge,
	getChallengeParticipants,
	joinChallenge,
	leaveChallenge,
	sendChallengeInvite
} from '$lib/server/api/challenges';
import { ApiError } from '$lib/server/api/client';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	try {
		const [challenge, participantsRes, activitiesRes, leaderboardRes] = await Promise.allSettled([
			getChallenge(params.id, locals.session.accessToken, locals.correlationId),
			getChallengeParticipants(params.id, locals.session.accessToken, locals.correlationId),
			listActivities(locals.session.accessToken, { status: 'active', limit: 20 }, locals.correlationId),
			getChallengeLeaderboard(params.id, locals.session.accessToken, locals.correlationId)
		]);

		if (challenge.status === 'rejected') {
			const reason = challenge.reason;
			if (reason instanceof ApiError && reason.status === 404) {
				throw error(404, 'Challenge not found');
			}
			throw reason;
		}

		return {
			challenge: challenge.value,
			participants: participantsRes.status === 'fulfilled' ? participantsRes.value : [],
			activities: activitiesRes.status === 'fulfilled' ? activitiesRes.value.items : [],
			leaderboard: leaderboardRes.status === 'fulfilled' ? leaderboardRes.value : [],
			currentUserId: locals.session.userId
		};
	} catch (err) {
		if (err instanceof ApiError && err.status === 404) {
			throw error(404, 'Challenge not found');
		}
		throw err;
	}
};

export const actions: Actions = {
	join: async ({ request, locals, params }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const activityId = String(formData.get('activityId') ?? '');
		if (!activityId) {
			return fail(400, { error: 'Please select an activity to link to this challenge.' });
		}
		try {
			await joinChallenge(params.id, activityId, locals.session.accessToken, locals.correlationId);
			return { successMessage: 'Joined challenge!' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	leave: async ({ locals, params }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		try {
			await leaveChallenge(params.id, locals.session.accessToken, locals.correlationId);
			return { successMessage: 'Left challenge.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	invite: async ({ request, locals, params }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const invitedUserId = String(formData.get('invitedUserId') ?? '').trim();
		if (!invitedUserId) {
			return fail(400, { error: 'User ID (UUID) is required.' });
		}
		try {
			await sendChallengeInvite(
				params.id,
				invitedUserId,
				locals.session.accessToken,
				locals.correlationId
			);
			return { successMessage: 'Invite sent.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	}
};
