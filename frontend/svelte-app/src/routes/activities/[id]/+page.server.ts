import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createLogInputSchema, updateScheduleInputSchema } from '$lib/schemas/activity.schema';
import {
	archiveActivity,
	getActivity,
	listActivityLogs,
	logActivity,
	updateActivitySchedule
} from '$lib/server/api/activities';
import { ApiError } from '$lib/server/api/client';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	try {
		const [activity, logsRes] = await Promise.all([
			getActivity(params.id, locals.session.accessToken, locals.correlationId),
			listActivityLogs(params.id, locals.session.accessToken, { limit: 20 }, locals.correlationId)
		]);
		return { activity, logs: logsRes.items };
	} catch (err) {
		if (err instanceof ApiError && err.status === 404) {
			throw error(404, 'Activity not found');
		}
		throw err;
	}
};

export const actions: Actions = {
	log: async ({ request, locals, params }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const status = String(formData.get('status') ?? 'completed');
		const notes = String(formData.get('notes') ?? '').trim();
		const occurredAt = String(formData.get('occurredAt') ?? '').trim() || new Date().toISOString();

		const parsed = createLogInputSchema.safeParse({
			status: status === 'missed' ? 'missed' : 'completed',
			occurredAt,
			notes: notes || undefined
		});
		if (!parsed.success) {
			return fail(400, { error: parsed.error.issues[0]?.message ?? 'Invalid log payload.' });
		}

		try {
			await logActivity(params.id, parsed.data, locals.session.accessToken, locals.correlationId);
			return { successMessage: `Logged ${parsed.data.status}.` };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	updateSchedule: async ({ request, locals, params }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		const formData = await request.formData();
		const frequency = String(formData.get('frequency') ?? 'daily');
		const timeOfDay = String(formData.get('timeOfDay') ?? '').trim();
		const timezone = String(formData.get('timezone') ?? 'UTC').trim();
		const startDate = String(formData.get('startDate') ?? '').trim();

		const parsed = updateScheduleInputSchema.safeParse({
			frequency: frequency === 'weekly' || frequency === 'custom' ? frequency : 'daily',
			timeOfDay: timeOfDay || undefined,
			timezone: timezone || 'UTC',
			startDate
		});
		if (!parsed.success) {
			return fail(400, { error: parsed.error.issues[0]?.message ?? 'Invalid schedule.' });
		}

		try {
			await updateActivitySchedule(
				params.id,
				parsed.data,
				locals.session.accessToken,
				locals.correlationId
			);
			return { successMessage: 'Schedule updated.' };
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	},

	archive: async ({ locals, params }) => {
		if (!locals.session?.tenantId) {
			throw redirect(303, '/login');
		}
		try {
			await archiveActivity(params.id, locals.session.accessToken, locals.correlationId);
			throw redirect(303, '/activities');
		} catch (err) {
			if (err instanceof ApiError) {
				return fail(err.status >= 400 && err.status < 600 ? err.status : 400, { error: err.message });
			}
			throw err;
		}
	}
};
