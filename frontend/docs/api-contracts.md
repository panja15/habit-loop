# HabitLoop API Contracts (Verified from Backend Source)

All browser traffic goes to the SvelteKit BFF (`frontend/app`), which communicates server-to-server with `GATEWAY_URL` (default `http://api-gateway:3000` in Docker Compose).

## 1. Auth (`user-service` via `/api/v1/auth`)

| Method | Path | Auth | Request Body | Success Response |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | `{ tenantName, email, password (min 8) }` | `201 { user: { id, email }, tenant: { id, name, role }, accessToken, refreshToken }` |
| `POST` | `/api/v1/auth/login` | Public | `{ email, password }` | `200 { user: { id, email }, tenants: [{ id, name, role }], accessToken, token }` (pre-tenant JWT: `{ sub }` only) |
| `POST` | `/api/v1/auth/select-tenant` | Bearer JWT | `{ tenantId }` | `200 { accessToken, refreshToken, tenant: { id, name, role } }` |
| `POST` | `/api/v1/auth/refresh` | Public | `{ refreshToken }` | `200 { accessToken, refreshToken }` (single-use rotation) |
| `POST` | `/api/v1/auth/logout` | Bearer JWT | `{ refreshToken }` | `200 { message }` |

- **Access Token Claims**: `sub` (UUID), `tenantId` (UUID, absent in pre-tenant login token), `role` (`"admin" | "member"`), `iat`, `exp` (`15m` default), HS256.

## 2. Activities (`activity-service` via `/api/v1/activities`, Bearer JWT)

| Method | Path | Query / Body | Response |
|---|---|---|---|
| `GET` | `/api/v1/activities` | `?page=1&limit=20&status=active\|archived` | `200 { success: true, data: Activity[], pagination: { total, page, limit, totalPages } }` |
| `POST` | `/api/v1/activities` | `{ name, description?, category?, schedule? }` | `201 { success: true, message, data: Activity }` |
| `GET` | `/api/v1/activities/:id` | — | `200 { success: true, data: Activity }` (`404` cross-tenant/user) |
| `PATCH` | `/api/v1/activities/:id` | `{ name?, description?, category? }` | `200 { success: true, message, data: Activity }` (`409 ACTIVITY_ARCHIVED`) |
| `DELETE` | `/api/v1/activities/:id` | — | `204` (idempotent archive) |
| `PUT` | `/api/v1/activities/:id/schedule` | `{ frequency, daysOfWeek?, timeOfDay?, timezone?, startDate, endDate? }` | `200 \| 201 { success: true, message, data: Schedule }` |
| `POST` | `/api/v1/activities/:id/logs` | `{ status: "completed"\|"missed", occurredAt, notes? }` | `201 { success: true, message, data: ActivityLog }` |
| `GET` | `/api/v1/activities/:id/logs` | `?page=1&limit=20&status&startDate&endDate` | `200 { success: true, data: ActivityLog[], pagination }` |

## 3. Challenges (`challenge-service` via `/api/v1/challenges` & `/api/v1/challenge-invites`, Bearer JWT)

Envelope: `{ status: "success", data: { ... } }` (note: `GET /challenges` does not return `pagination`).

- `POST /api/v1/challenges` (`{ title, description?, visibility: "private"|"public", targetCount, startDate, endDate, timezone }`) -> `201 { status: "success", data: { challenge } }`
- `GET /api/v1/challenges` -> `200 { status: "success", data: { challenges } }`
- `GET /api/v1/challenges/:id` -> `200 { status: "success", data: { challenge } }`
- `POST /api/v1/challenges/:id/join` (`{ activityId }`) -> `201 { status: "success", data: { participation } }`
- `POST /api/v1/challenges/:id/leave` -> `200 { status: "success", message }`
- `GET /api/v1/challenges/:id/progress` -> `200 { status: "success", data }`
- `GET /api/v1/challenges/:id/participants` -> `200 { status: "success", data }`
- `POST /api/v1/challenges/:id/invites` (`{ invitedUserId, expiresAt? }`) -> `201 { status: "success", data: { invite } }`
- `GET /api/v1/challenges/:id/invites` -> `200 { status: "success", data: { invites } }`
- `GET /api/v1/challenge-invites/my-invites` -> `200 { status: "success", data: { invites } }`
- `POST /api/v1/challenge-invites/:id/accept` -> `200 { status: "success", data }`
- `POST /api/v1/challenge-invites/:id/reject` -> `200 { status: "success", data }`
- `DELETE /api/v1/challenge-invites/:id` -> `200 { status: "success", message }`

## 4. Integrations (`integration-service` via `/api/v1/integrations`, Bearer JWT except webhook)

Providers: `"mock" | "strava" | "fitbit" | "apple_health" | "google_fit"`.

- `POST /api/v1/integrations` (`{ provider, name, metadata? }`) -> `201 { success: true, data: IntegrationWithSecret }` (secret shown once)
- `GET /api/v1/integrations?status=active|inactive|revoked` -> `200 { success: true, data: Integration[] }`
- `GET /api/v1/integrations/:id` -> `200 { success: true, data: Integration }`
- `PATCH /api/v1/integrations/:id` (`{ status?, name?, metadata? }`) -> `200 { success: true, data: Integration }`
- `DELETE /api/v1/integrations/:id` -> `200 { success: true, message }`
- `POST /api/v1/integrations/:id/rotate-secret` -> `200 { success: true, data: { secret } }`
- `POST /api/v1/integrations/:id/links` (`{ activityId, externalAccountId, eventType }`) -> `201 { success: true, data: Link }`
- `GET /api/v1/integrations/:id/links` -> `200 { success: true, data: Link[] }`
- `DELETE /api/v1/integrations/:id/links/:linkId` -> `200 { success: true, message }`
- `GET /api/v1/integrations/:id/events` -> `200 { success: true, data: IntegrationEvent[], pagination? }`
- `POST /api/v1/integrations/webhooks/:provider` (HMAC auth, no user JWT)

## 5. Analytics (`analytics-service` via `/api/v1/analytics`, Bearer JWT)

Implemented in `analytics-service`:
- `GET /api/v1/analytics/users/:userId/summary` -> `200 { success: true, data: { totalCompleted, totalMissed, completionRate, activeStreaks } }`
- `GET /api/v1/analytics/users/:userId/streaks` -> `200 { success: true, data: UserStreak[] }`
- `GET /api/v1/analytics/users/:userId/trends` -> `200 { success: true, data: DailyTrend[] }`
- `GET /api/v1/analytics/challenges/:challengeId/leaderboard` -> `200 { success: true, data: LeaderboardItem[] }`

## 6. Recommendations (`recommendation-service` via `/api/v1/recommendations`, Bearer JWT)

- `GET /api/v1/recommendations?status=pending&activityId=&page=1&limit=20` -> `200 { success: true, data: Recommendation[], pagination, meta: { stale, lastGeneratedAt } }`
- `GET /api/v1/recommendations/:id` -> `200 { success: true, data: Recommendation }`
- `POST /api/v1/recommendations/refresh` (`{ activityId? }`) -> `200 { success: true, data: Recommendation[], meta }`
- `POST /api/v1/recommendations/:id/apply` -> `200 { success: true, message, data: { recommendation, schedule } }` (`409 RECOMMENDATION_OUTDATED`, `422 INVALID_PROPOSED_SCHEDULE`, `503 UPSTREAM_UNAVAILABLE`)
- `POST /api/v1/recommendations/:id/dismiss` -> `200 { success: true, message, data: Recommendation }`

## 7. Backend Gaps & BFF Workarounds
1. **Analytics missing `/timing`, filtered `/trends`, & `/tenant/summary`**: BFF aggregates `/users/:userId/trends` into day/week series and shows unavailable states for `/timing` and `/tenant/summary` when `404` is returned.
2. **No WebSocket / SSE push channel**: BFF `/api/dashboard` endpoint + rune-based polling controller (`15s` visible, `1.5s` fast-poll after logging with optimistic UI).
3. **No global recent-logs endpoint**: BFF caps fan-out to top 5 active activities (`limit=5`) and fetches latest logs (`limit=5`) in parallel.
4. **No user-lookup endpoint for challenge invites**: Invite form takes target `invitedUserId` UUID.
