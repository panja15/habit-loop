import { getContext, setContext } from 'svelte';

export type PublicSession = App.PageData['session'];

const SESSION_CTX_KEY = Symbol('habitloop-session-state');

export class SessionState {
	session = $state<PublicSession>(null);
	correlationId = $state<string>('');

	readonly isAuthenticated = $derived(this.session !== null);
	readonly hasTenant = $derived(this.session !== null && this.session.tenantId !== null);
	readonly activeTenant = $derived.by(() => {
		if (!this.session?.tenantId || !this.session.tenants) {
			return null;
		}
		return this.session.tenants.find((t) => t.id === this.session?.tenantId) ?? null;
	});

	constructor(initialSession: PublicSession, correlationId: string) {
		this.session = initialSession;
		this.correlationId = correlationId;
	}

	sync(nextSession: PublicSession, correlationId: string): void {
		this.session = nextSession;
		this.correlationId = correlationId;
	}
}

export function createSessionState(initialSession: PublicSession, correlationId: string): SessionState {
	const state = new SessionState(initialSession, correlationId);
	setContext(SESSION_CTX_KEY, state);
	return state;
}

export function getSessionState(): SessionState {
	return getContext<SessionState>(SESSION_CTX_KEY);
}
