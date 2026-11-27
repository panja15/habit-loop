import { describe, expect, it, vi } from 'vitest';
import {
	decodeJwtPayload,
	isTokenExpiringSoon,
	setAuthCookies,
	validateRedirectTo
} from './session';

function makeJwt(payload: Record<string, unknown>): string {
	const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
	const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
	return `${header}.${body}.sig`;
}

describe('session helpers', () => {
	it('rejects open-redirect payloads and allows safe relative paths', () => {
		expect(validateRedirectTo('/activities')).toBe('/activities');
		expect(validateRedirectTo('/activities/123?tab=logs')).toBe('/activities/123?tab=logs');
		expect(validateRedirectTo('https://evil.example.com')).toBe('/dashboard');
		expect(validateRedirectTo('//evil.example.com')).toBe('/dashboard');
		expect(validateRedirectTo('/\\evil.example.com')).toBe('/dashboard');
		expect(validateRedirectTo('/foo\r\nSet-Cookie: a=b')).toBe('/dashboard');
		expect(validateRedirectTo('')).toBe('/dashboard');
		expect(validateRedirectTo(null)).toBe('/dashboard');
	});

	it('decodes JWT claims and detects near-expiry tokens', () => {
		const futureExp = Math.floor(Date.now() / 1000) + 300;
		const soonExp = Math.floor(Date.now() / 1000) + 10;
		const validToken = makeJwt({
			sub: 'user-1',
			tenantId: 'tenant-1',
			role: 'member',
			exp: futureExp
		});
		const expiringToken = makeJwt({
			sub: 'user-1',
			tenantId: 'tenant-1',
			role: 'admin',
			exp: soonExp
		});

		expect(decodeJwtPayload(validToken)).toEqual({
			sub: 'user-1',
			tenantId: 'tenant-1',
			role: 'member',
			exp: futureExp
		});
		expect(isTokenExpiringSoon(validToken, 30)).toBe(false);
		expect(isTokenExpiringSoon(expiringToken, 30)).toBe(true);
		expect(decodeJwtPayload('not-a-jwt')).toBeNull();
	});

	it('writes httpOnly SameSite=Lax cookies without exposing tokens', () => {
		const set = vi.fn();
		const del = vi.fn();
		const cookies = { set, delete: del } as unknown as Parameters<typeof setAuthCookies>[0];

		setAuthCookies(cookies, {
			accessToken: 'acc-1',
			refreshToken: 'ref-1',
			email: 'a@example.com'
		});

		expect(set).toHaveBeenCalledWith(
			'hl_access',
			'acc-1',
			expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' })
		);
		expect(set).toHaveBeenCalledWith(
			'hl_refresh',
			'ref-1',
			expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' })
		);
	});
});
