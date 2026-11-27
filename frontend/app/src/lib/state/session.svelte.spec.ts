import { describe, expect, it } from 'vitest';
import { SessionState } from './session.svelte';

describe('SessionState SSR isolation', () => {
	it('keeps per-request session instances completely isolated', () => {
		const reqA = new SessionState(
			{
				userId: 'user-a',
				email: 'a@example.com',
				tenantId: 'tenant-a',
				role: 'admin'
			},
			'corr-a'
		);

		const reqB = new SessionState(
			{
				userId: 'user-b',
				email: 'b@example.com',
				tenantId: 'tenant-b',
				role: 'member'
			},
			'corr-b'
		);

		expect(reqA.session?.userId).toBe('user-a');
		expect(reqB.session?.userId).toBe('user-b');

		reqA.sync(null, 'corr-a-2');
		expect(reqA.isAuthenticated).toBe(false);
		expect(reqB.isAuthenticated).toBe(true);
		expect(reqB.session?.tenantId).toBe('tenant-b');
	});
});
