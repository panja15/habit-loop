import crypto from 'node:crypto';

const GATEWAY_URL = (process.env.API_GATEWAY_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const DEMO_EMAIL = process.env.DEMO_EMAIL ?? 'demo.runner@habitloop.local';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? 'DemoPass123!';
const DEMO_PARTNER_EMAIL = process.env.DEMO_PARTNER_EMAIL ?? 'demo.partner@habitloop.local';
const DEMO_PARTNER_PASSWORD = process.env.DEMO_PARTNER_PASSWORD ?? 'DemoPass123!';
const WORKSPACE_NAME = 'Cadence Studio';

interface ApiResult<T = Record<string, unknown>> {
	status: number;
	data: T;
}

async function api<T = Record<string, unknown>>(
	path: string,
	opts: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {}
): Promise<ApiResult<T>> {
	const headers: Record<string, string> = {
		Accept: 'application/json',
		...(opts.headers ?? {})
	};
	if (opts.token) {
		headers.Authorization = `Bearer ${opts.token}`;
	}
	let rawBody: string | undefined;
	if (opts.body !== undefined) {
		headers['Content-Type'] = 'application/json';
		rawBody = JSON.stringify(opts.body);
	}
	const res = await fetch(`${GATEWAY_URL}${path}`, {
		method: opts.method ?? 'GET',
		headers,
		body: rawBody
	});
	const text = await res.text();
	let data = {} as T;
	if (text) {
		try {
			data = JSON.parse(text) as T;
		} catch {
			data = { raw: text } as unknown as T;
		}
	}
	return { status: res.status, data };
}

interface AuthSession {
	accessToken: string;
	userId: string;
	tenantId: string;
}

async function ensureUserSession(
	email: string,
	password: string,
	name: string,
	workspaceName: string
): Promise<AuthSession> {
	const login = await api<Record<string, unknown>>('/api/v1/auth/login', {
		method: 'POST',
		body: { email, password }
	});

	if (login.status === 200) {
		const d = login.data;
		const preToken = typeof d.tempToken === 'string' ? d.tempToken : typeof d.accessToken === 'string' ? d.accessToken : '';
		const tenants = (d.tenants as Array<{ id: string; name: string }>) ?? [];
		const target = tenants.find((t) => t.name === workspaceName) ?? tenants[0];
		if (preToken && target) {
			const sel = await api<Record<string, unknown>>('/api/v1/auth/select-tenant', {
				method: 'POST',
				token: preToken,
				body: { tenantId: target.id }
			});
			if (sel.status === 200 && typeof sel.data.accessToken === 'string') {
				return {
					accessToken: sel.data.accessToken,
					userId: (d.user as { id: string }).id,
					tenantId: target.id
				};
			}
		}
		if (typeof d.accessToken === 'string' && d.tenant && typeof (d.tenant as { id?: string }).id === 'string') {
			return {
				accessToken: d.accessToken,
				userId: (d.user as { id: string }).id,
				tenantId: (d.tenant as { id: string }).id
			};
		}
	}

	const reg = await api<Record<string, unknown>>('/api/v1/auth/register', {
		method: 'POST',
		body: { email, password, name, tenantName: workspaceName }
	});
	if (reg.status !== 201 && reg.status !== 200) {
		throw new Error(`Failed to register/login ${email}: HTTP ${reg.status} ${JSON.stringify(reg.data)}`);
	}
	return {
		accessToken: reg.data.accessToken as string,
		userId: (reg.data.user as { id: string }).id,
		tenantId: (reg.data.tenant as { id: string }).id
	};
}

function isoDateDaysAgo(daysAgo: number): string {
	const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
	return d.toISOString().slice(0, 10);
}

async function main(): Promise<void> {
	console.log(`Seeding HabitLoop demo data via ${GATEWAY_URL}...`);
	const primary = await ensureUserSession(DEMO_EMAIL, DEMO_PASSWORD, 'Demo Runner', WORKSPACE_NAME);
	console.log(`Primary user ready (workspace ${primary.tenantId}).`);

	const startDate = isoDateDaysAgo(45);
	const habitSpecs = [
		{
			name: 'Morning Run',
			description: 'Easy 5k cadence loop before work.',
			category: 'fitness',
			schedule: { frequency: 'daily', timeOfDay: '06:30', timezone: 'UTC', startDate },
			logHour: '06:40:00',
			pattern: (dayOffset: number) => dayOffset % 9 !== 0 // strong streak with occasional rest day
		},
		{
			name: 'Deep Reading',
			description: '20 pages of non-fiction.',
			category: 'learning',
			schedule: { frequency: 'daily', timeOfDay: '20:00', timezone: 'UTC', startDate },
			logHour: '07:30:00', // consistently completed in the morning instead of 20:00!
			pattern: (dayOffset: number) => dayOffset % 7 !== 0
		},
		{
			name: 'Hydration Check',
			description: 'Two liters before midday.',
			category: 'health',
			schedule: { frequency: 'daily', timeOfDay: '09:00', timezone: 'UTC', startDate },
			logHour: '11:15:00',
			pattern: (dayOffset: number) => dayOffset < 14 || (dayOffset >= 20 && dayOffset % 4 !== 0)
		},
		{
			name: 'Mobility Flow',
			description: '15-minute hip and shoulder mobility.',
			category: 'fitness',
			schedule: {
				frequency: 'weekly',
				daysOfWeek: [1, 3, 5],
				timeOfDay: '18:00',
				timezone: 'UTC',
				startDate
			},
			logHour: '18:10:00',
			pattern: (dayOffset: number) => dayOffset % 2 === 0
		},
		{
			name: 'Evening Journal',
			description: 'Three-line reflection on today’s loop.',
			category: 'mindfulness',
			schedule: { frequency: 'daily', timeOfDay: '21:30', timezone: 'UTC', startDate },
			logHour: '21:45:00',
			pattern: (dayOffset: number) => dayOffset % 5 !== 0 && dayOffset !== 3 && dayOffset !== 4
		}
	];

	const existingRes = await api<{ data?: Array<{ id: string; name: string }> }>(
		'/api/v1/activities?limit=50',
		{ token: primary.accessToken }
	);
	const existingByName = new Map(
		(existingRes.data.data ?? []).map((a) => [a.name, a])
	);

	const habitMap = new Map<string, string>();
	let logsCreated = 0;

	for (const spec of habitSpecs) {
		let activityId = existingByName.get(spec.name)?.id;
		if (!activityId) {
			const created = await api<{ data?: { id: string } }>('/api/v1/activities', {
				method: 'POST',
				token: primary.accessToken,
				body: {
					name: spec.name,
					description: spec.description,
					category: spec.category,
					schedule: spec.schedule
				}
			});
			if (created.status !== 201 && created.status !== 200) {
				throw new Error(`Failed creating habit ${spec.name}: HTTP ${created.status}`);
			}
			const createdId = created.data.data?.id;
			if (!createdId) {
				throw new Error(`Missing activity id for ${spec.name}`);
			}
			activityId = createdId;
		}
		habitMap.set(spec.name, activityId);

		const logsRes = await api<{ data?: Array<{ id: string }> }>(
			`/api/v1/activities/${activityId}/logs?limit=60`,
			{ token: primary.accessToken }
		);
		const existingLogCount = logsRes.data.data?.length ?? 0;
		if (existingLogCount < 20) {
			for (let daysAgo = 44; daysAgo >= 0; daysAgo--) {
				// Leave a few gaps where nothing is logged
				if (daysAgo === 18 || daysAgo === 19 || daysAgo === 31) continue;
				const status = spec.pattern(daysAgo) ? 'completed' : 'missed';
				const occurredAt = `${isoDateDaysAgo(daysAgo)}T${spec.logHour}.000Z`;
				const logRes = await api(`/api/v1/activities/${activityId}/logs`, {
					method: 'POST',
					token: primary.accessToken,
					body: {
						status,
						occurredAt,
						notes: status === 'completed' ? 'Demo cadence log' : 'Rest / skipped day'
					}
				});
				if (logRes.status === 201 || logRes.status === 200) {
					logsCreated++;
				}
			}
		}
	}
	console.log(`Habits ready (${habitMap.size} total, ${logsCreated} new logs seeded).`);

	// Challenges (1 private, 1 public)
	const challengesRes = await api<{
		data?: { challenges?: Array<{ id: string; title: string; visibility: string }> };
	}>('/api/v1/challenges', { token: primary.accessToken });
	const challengesList = challengesRes.data.data?.challenges ?? [];
	const chByTitle = new Map(challengesList.map((c) => [c.title, c]));

	const challengeStart = isoDateDaysAgo(10);
	const challengeEnd = isoDateDaysAgo(-20);

	async function ensureChallenge(
		title: string,
		description: string,
		visibility: 'private' | 'public',
		targetCount: number
	): Promise<string> {
		const existing = chByTitle.get(title);
		if (existing) return existing.id;
		const res = await api<{ data?: { challenge?: { id: string } } }>('/api/v1/challenges', {
			method: 'POST',
			token: primary.accessToken,
			body: {
				title,
				description,
				visibility,
				targetCount,
				startDate: challengeStart,
				endDate: challengeEnd,
				timezone: 'UTC'
			}
		});
		if (res.status !== 201 && res.status !== 200) {
			throw new Error(`Failed creating challenge ${title}: HTTP ${res.status}`);
		}
		const challengeId = res.data.data?.challenge?.id;
		if (!challengeId) {
			throw new Error(`Missing challenge id for ${title}`);
		}
		return challengeId;
	}

	let privateChallengeId = '';
	let publicChallengeId = '';
	if (challengesRes.status === 200) {
		privateChallengeId = await ensureChallenge(
			'30-Day Dawn Run',
			'Workspace sprint for consistent morning runs.',
			'private',
			21
		);
		publicChallengeId = await ensureChallenge(
			'Global Hydration Sprint',
			'Public 20-day hydration consistency challenge.',
			'public',
			20
		);

		const runId = habitMap.get('Morning Run');
		const hydroId = habitMap.get('Hydration Check');
		if (runId) {
			await api(`/api/v1/challenges/${privateChallengeId}/join`, {
				method: 'POST',
				token: primary.accessToken,
				body: { activityId: runId }
			});
		}
		if (hydroId) {
			await api(`/api/v1/challenges/${publicChallengeId}/join`, {
				method: 'POST',
				token: primary.accessToken,
				body: { activityId: hydroId }
			});
		}

		// Second user joins the public challenge (and private if in workspace)
		const partner = await ensureUserSession(
			DEMO_PARTNER_EMAIL,
			DEMO_PARTNER_PASSWORD,
			'Demo Partner',
			'Partner Studio'
		);
		const partnerActs = await api<{ data?: Array<{ id: string }> }>(
			'/api/v1/activities?limit=5',
			{ token: partner.accessToken }
		);
		let partnerActId = partnerActs.data.data?.[0]?.id;
		if (!partnerActId) {
			const createdPartnerAct = await api<{ data?: { id: string } }>('/api/v1/activities', {
				method: 'POST',
				token: partner.accessToken,
				body: {
					name: 'Partner Hydration',
					category: 'health',
					schedule: { frequency: 'daily', timeOfDay: '09:00', timezone: 'UTC', startDate }
				}
			});
			partnerActId = createdPartnerAct.data.data?.id;
		}
		if (partnerActId) {
			await api(`/api/v1/challenges/${publicChallengeId}/join`, {
				method: 'POST',
				token: partner.accessToken,
				body: { activityId: partnerActId }
			});
		}
		console.log(`Challenges ready (private=${privateChallengeId}, public=${publicChallengeId}).`);
	} else {
		console.warn(`Skipping challenges seed: GET /api/v1/challenges returned HTTP ${challengesRes.status}.`);
	}

	// Integration + link + signed mock events
	const intList = await api<{ data?: Array<{ id: string; name: string }> }>(
		'/api/v1/integrations',
		{ token: primary.accessToken }
	);
	const existingInt = (intList.data.data ?? []).find((i) => i.name === 'Demo Mock Tracker');
	if (!existingInt) {
		const createdInt = await api<{ data?: { id: string; secret?: string; webhookSecret?: string } }>(
			'/api/v1/integrations',
			{
				method: 'POST',
				token: primary.accessToken,
				body: { provider: 'mock', name: 'Demo Mock Tracker' }
			}
		);
		if (createdInt.status === 201 || createdInt.status === 200) {
			const intId = createdInt.data.data?.id;
			const secret = createdInt.data.data?.secret ?? createdInt.data.data?.webhookSecret ?? '';
			const runId = habitMap.get('Morning Run');
			if (intId && runId) {
				await api(`/api/v1/integrations/${intId}/links`, {
					method: 'POST',
					token: primary.accessToken,
					body: {
						activityId: runId,
						externalAccountId: 'demo-runner-01',
						eventType: 'activity.created'
					}
				});
			}
			if (secret) {
				for (let i = 1; i <= 3; i++) {
					const payload = JSON.stringify({
						externalEventId: `demo-evt-${Date.now()}-${i}`,
						externalAccountId: 'demo-runner-01',
						eventType: 'activity.created',
						occurredAt: `${isoDateDaysAgo(i)}T06:45:00.000Z`
					});
					const timestamp = String(Math.floor(Date.now() / 1000));
					const signature = crypto
						.createHmac('sha256', secret)
						.update(`${timestamp}.${payload}`)
						.digest('hex');
					await fetch(`${GATEWAY_URL}/api/v1/integrations/webhooks/mock`, {
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
							'x-habitloop-integration-id': intId,
							'x-habitloop-timestamp': timestamp,
							'x-habitloop-signature': signature
						},
						body: payload
					});
				}
			}
			console.log(`Integration ready (${intId}) with link and 3 mock webhook events.`);
		}
	} else {
		console.log(`Integration already present (${existingInt.id}).`);
	}

	// Trigger recommendation refresh (best-effort)
	const recRes = await api('/api/v1/recommendations/refresh', {
		method: 'POST',
		token: primary.accessToken
	});
	console.log(`Recommendations refresh status: HTTP ${recRes.status}`);
	console.log('Demo seed complete.');
}

main().catch((err) => {
	console.error('seed:demo failed:', err instanceof Error ? err.message : err);
	process.exit(1);
});
