import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { listMyInvites, respondToInvite } from '$lib/server/api/challenges';
import { ApiError } from '$lib/server/api/client';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	try {
		const invites = await listMyInvites(locals.session.accessToken, locals.correlationId);
		return { invites, unavailable: false };
	} catch (err) {
		const status = err instanceof ApiError ? err.status : 500;
		console.error('[challenges.invites.load] Failed to load invites', {
			status,
			correlationId: locals.correlationId
		});
		return { invites: [], unavailable: true };
	}
};

export const actions: Actions = {
	accept: async ({ request, locals }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const inviteId = String(formData.get('inviteId') ?? '');
		if (!inviteId) return fail(400, { error: 'Invite ID missing.' });
		try {
			await respondToInvite(inviteId, 'accept', locals.session.accessToken, locals.correlationId);
			return { successMessage: 'Invite accepted.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	reject: async ({ request, locals }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const inviteId = String(formData.get('inviteId') ?? '');
		if (!inviteId) return fail(400, { error: 'Invite ID missing.' });
		try {
			await respondToInvite(inviteId, 'reject', locals.session.accessToken, locals.correlationId);
			return { successMessage: 'Invite declined.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	}
};
