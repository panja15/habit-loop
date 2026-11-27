import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createActivityInputSchema } from '$lib/schemas/activity.schema';
import { createActivity } from '$lib/server/api/activities';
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
		const name = String(formData.get('name') ?? '').trim();
		const description = String(formData.get('description') ?? '').trim();
		const category = String(formData.get('category') ?? '').trim();
		const frequencyRaw = String(formData.get('frequency') ?? '');
		const timeOfDay = String(formData.get('timeOfDay') ?? '').trim();
		const timezone = String(formData.get('timezone') ?? 'UTC').trim();
		const startDate = String(formData.get('startDate') ?? '').trim();

		const schedule =
			frequencyRaw && startDate
				? {
						frequency: frequencyRaw,
						timeOfDay: timeOfDay || undefined,
						timezone: timezone || 'UTC',
						startDate
					}
				: undefined;

		const parsed = createActivityInputSchema.safeParse({
			name,
			description: description || undefined,
			category: category || undefined,
			schedule
		});

		if (!parsed.success) {
			return fail(400, {
				name,
				description,
				category,
				error: parsed.error.issues[0]?.message ?? 'Invalid activity data.'
			});
		}

		try {
			const created = await createActivity(
				parsed.data,
				locals.session.accessToken,
				locals.correlationId
			);
			throw redirect(303, `/activities/${created.id}`);
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, {
					name,
					description,
					category,
					error: err.message
				});
			}
			throw err;
		}
	}
};
