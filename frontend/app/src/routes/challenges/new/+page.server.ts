import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createChallengeInputSchema } from '$lib/schemas/challenge.schema';
import { createChallenge } from '$lib/server/api/challenges';
import { ApiError } from '$lib/server/api/client';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	return {};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const title = String(formData.get('title') ?? '').trim();
		const description = String(formData.get('description') ?? '').trim();
		const visibility = String(formData.get('visibility') ?? 'private');
		const targetCount = formData.get('targetCount');
		const startDate = String(formData.get('startDate') ?? '').trim();
		const endDate = String(formData.get('endDate') ?? '').trim();
		const timezone = String(formData.get('timezone') ?? 'UTC').trim();

		const parsed = createChallengeInputSchema.safeParse({
			title,
			description: description || undefined,
			visibility: visibility === 'public' ? 'public' : 'private',
			targetCount,
			startDate,
			endDate,
			timezone: timezone || 'UTC'
		});

		if (!parsed.success) {
			return fail(400, {
				title,
				description,
				error: parsed.error.issues[0]?.message ?? 'Invalid challenge fields.'
			});
		}

		try {
			const created = await createChallenge(
				parsed.data,
				locals.session.accessToken,
				locals.correlationId
			);
			throw redirect(303, `/challenges/${created.id}`);
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, {
					title,
					description,
					error: err.message
				});
			}
			throw err;
		}
	}
};
