import { z } from 'zod';
import {
	activityDetailResponseSchema,
	activityListResponseSchema,
	activityLogCreateResponseSchema,
	activityLogListResponseSchema,
	activityMutationResponseSchema,
	scheduleMutationResponseSchema,
	type Activity,
	type ActivityLog,
	type ActivitySchedule,
	type CreateActivityInput,
	type CreateLogInput,
	type Pagination,
	type UpdateScheduleInput
} from '$lib/schemas/activity.schema';
import { gatewayFetch } from './client';

export async function listActivities(
	accessToken: string,
	opts: { page?: number; limit?: number; status?: 'active' | 'archived' } = {},
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<{ items: Activity[]; pagination?: Pagination }> {
	const params = new URLSearchParams();
	if (opts.page) params.set('page', String(opts.page));
	if (opts.limit) params.set('limit', String(opts.limit));
	if (opts.status) params.set('status', opts.status);
	const qs = params.toString();

	const res = await gatewayFetch({
		path: `/api/v1/activities${qs ? `?${qs}` : ''}`,
		accessToken,
		correlationId,
		schema: activityListResponseSchema,
		fetchImpl
	});
	return { items: res.data, pagination: res.pagination };
}

export async function getActivity(
	id: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<Activity> {
	const res = await gatewayFetch({
		path: `/api/v1/activities/${encodeURIComponent(id)}`,
		accessToken,
		correlationId,
		schema: activityDetailResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function createActivity(
	input: CreateActivityInput,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<Activity> {
	const res = await gatewayFetch({
		path: '/api/v1/activities',
		method: 'POST',
		body: input,
		accessToken,
		correlationId,
		schema: activityMutationResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function archiveActivity(
	id: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<void> {
	await gatewayFetch({
		path: `/api/v1/activities/${encodeURIComponent(id)}`,
		method: 'DELETE',
		accessToken,
		correlationId,
		schema: z.unknown(),
		fetchImpl
	});
}

export async function updateActivitySchedule(
	id: string,
	input: UpdateScheduleInput,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<ActivitySchedule> {
	const res = await gatewayFetch({
		path: `/api/v1/activities/${encodeURIComponent(id)}/schedule`,
		method: 'PUT',
		body: input,
		accessToken,
		correlationId,
		schema: scheduleMutationResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function listActivityLogs(
	id: string,
	accessToken: string,
	opts: { page?: number; limit?: number; status?: 'completed' | 'missed' } = {},
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<{ items: ActivityLog[]; pagination?: Pagination }> {
	const params = new URLSearchParams();
	if (opts.page) params.set('page', String(opts.page));
	if (opts.limit) params.set('limit', String(opts.limit));
	if (opts.status) params.set('status', opts.status);
	const qs = params.toString();

	const res = await gatewayFetch({
		path: `/api/v1/activities/${encodeURIComponent(id)}/logs${qs ? `?${qs}` : ''}`,
		accessToken,
		correlationId,
		schema: activityLogListResponseSchema,
		fetchImpl
	});
	return { items: res.data, pagination: res.pagination };
}

export async function logActivity(
	id: string,
	input: CreateLogInput,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<ActivityLog> {
	const res = await gatewayFetch({
		path: `/api/v1/activities/${encodeURIComponent(id)}/logs`,
		method: 'POST',
		body: input,
		accessToken,
		correlationId,
		schema: activityLogCreateResponseSchema,
		fetchImpl
	});
	return res.data;
}
