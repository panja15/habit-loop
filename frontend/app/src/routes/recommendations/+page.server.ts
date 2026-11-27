import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { ApiError } from '$lib/server/api/client';
import {
	applyRecommendation,
	dismissRecommendation,
	listRecommendations,
	refreshRecommendations
} from '$lib/server/api/recommendations';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	const status = url.searchParams.get('status') ?? 'pending';
	const res = await listRecommendations(
		locals.session.accessToken,
		{ status, limit: 20 },
		locals.correlationId
	);
	return {
		recommendations: res.items,
		meta: res.meta,
		status
	};
};

export const actions: Actions = {
	refresh: async ({ locals }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		try {
			await refreshRecommendations(locals.session.accessToken, undefined, locals.correlationId);
			return { successMessage: 'Recommendations refreshed.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	apply: async ({ request, locals }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const id = String(formData.get('id') ?? '');
		if (!id) return fail(400, { error: 'Recommendation ID required.' });
		try {
			await applyRecommendation(id, locals.session.accessToken, locals.correlationId);
			return { successMessage: 'Recommended schedule applied.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, {
					error: err.message,
					outdated: err.code === 'RECOMMENDATION_OUTDATED'
				});
			}
			throw err;
		}
	},

	dismiss: async ({ request, locals }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const id = String(formData.get('id') ?? '');
		if (!id) return fail(400, { error: 'Recommendation ID required.' });
		try {
			await dismissRecommendation(id, locals.session.accessToken, locals.correlationId);
			return { successMessage: 'Recommendation dismissed.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	}
};
