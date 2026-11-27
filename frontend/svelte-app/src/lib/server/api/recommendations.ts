import {
	recommendationApplyResponseSchema,
	recommendationDismissResponseSchema,
	recommendationListResponseSchema,
	type Recommendation,
	type RecommendationMeta
} from '$lib/schemas/recommendation.schema';
import { gatewayFetch } from './client';

export async function listRecommendations(
	accessToken: string,
	opts: { status?: string; activityId?: string; page?: number; limit?: number } = {},
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<{ items: Recommendation[]; meta: RecommendationMeta }> {
	const params = new URLSearchParams();
	if (opts.status) params.set('status', opts.status);
	if (opts.activityId) params.set('activityId', opts.activityId);
	if (opts.page) params.set('page', String(opts.page));
	if (opts.limit) params.set('limit', String(opts.limit));
	const qs = params.toString();

	const res = await gatewayFetch({
		path: `/api/v1/recommendations${qs ? `?${qs}` : ''}`,
		accessToken,
		correlationId,
		schema: recommendationListResponseSchema,
		fetchImpl
	});
	return {
		items: res.data,
		meta: res.meta ?? { stale: false, lastGeneratedAt: null }
	};
}

export async function refreshRecommendations(
	accessToken: string,
	activityId?: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<{ items: Recommendation[]; meta: RecommendationMeta }> {
	const res = await gatewayFetch({
		path: '/api/v1/recommendations/refresh',
		method: 'POST',
		body: activityId ? { activityId } : {},
		accessToken,
		correlationId,
		schema: recommendationListResponseSchema,
		fetchImpl
	});
	return {
		items: res.data,
		meta: res.meta ?? { stale: false, lastGeneratedAt: null }
	};
}

export async function applyRecommendation(
	id: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<Recommendation> {
	const res = await gatewayFetch({
		path: `/api/v1/recommendations/${encodeURIComponent(id)}/apply`,
		method: 'POST',
		accessToken,
		correlationId,
		schema: recommendationApplyResponseSchema,
		fetchImpl
	});
	return res.data.recommendation;
}

export async function dismissRecommendation(
	id: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<Recommendation> {
	const res = await gatewayFetch({
		path: `/api/v1/recommendations/${encodeURIComponent(id)}/dismiss`,
		method: 'POST',
		accessToken,
		correlationId,
		schema: recommendationDismissResponseSchema,
		fetchImpl
	});
	return res.data;
}
