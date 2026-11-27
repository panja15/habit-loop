import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, gatewayFetch, singleFlightRefresh } from './client';

describe('gateway client', () => {
	it('attaches authorization and correlation headers and validates response schema', async () => {
		const fetchMock = vi.fn<typeof fetch>(async () => {
			return new Response(JSON.stringify({ ok: true }), {
				status: 200,
				headers: { 'content-type': 'application/json' }
			});
		});

		const result = await gatewayFetch({
			path: '/api/v1/activities',
			accessToken: 'jwt-123',
			correlationId: 'corr-abc',
			schema: z.object({ ok: z.boolean() }),
			fetchImpl: fetchMock
		});

		expect(result).toEqual({ ok: true });
		const init = fetchMock.mock.calls[0]?.[1];
		const headers = init?.headers as Headers;
		expect(headers.get('Authorization')).toBe('Bearer jwt-123');
		expect(headers.get('X-Correlation-ID')).toBe('corr-abc');
	});

	it('maps upstream HTTP errors including 409 RECOMMENDATION_OUTDATED', async () => {
		const fetchMock = vi.fn(async () => {
			return new Response(
				JSON.stringify({
					error: { code: 'RECOMMENDATION_OUTDATED', message: 'Stale' }
				}),
				{ status: 409, headers: { 'content-type': 'application/json' } }
			);
		});

		await expect(
			gatewayFetch({
				path: '/api/v1/recommendations/1/apply',
				method: 'POST',
				schema: z.object({ ok: z.boolean() }),
				fetchImpl: fetchMock as unknown as typeof fetch
			})
		).rejects.toMatchObject({
			name: 'ApiError',
			status: 409,
			code: 'RECOMMENDATION_OUTDATED'
		} satisfies Partial<ApiError>);
	});

	it('deduplicates concurrent single-flight refresh calls for the same refresh token', async () => {
		let calls = 0;
		const fetchMock = vi.fn(async () => {
			calls += 1;
			await new Promise((r) => setTimeout(r, 15));
			return new Response(
				JSON.stringify({ accessToken: 'new-acc', refreshToken: 'new-ref' }),
				{ status: 200, headers: { 'content-type': 'application/json' } }
			);
		});

		const [a, b, c] = await Promise.all([
			singleFlightRefresh('ref-token-1', 'c1', fetchMock as unknown as typeof fetch),
			singleFlightRefresh('ref-token-1', 'c2', fetchMock as unknown as typeof fetch),
			singleFlightRefresh('ref-token-1', 'c3', fetchMock as unknown as typeof fetch)
		]);

		expect(calls).toBe(1);
		expect(a.accessToken).toBe('new-acc');
		expect(b.refreshToken).toBe('new-ref');
		expect(c.accessToken).toBe('new-acc');
	});
});
