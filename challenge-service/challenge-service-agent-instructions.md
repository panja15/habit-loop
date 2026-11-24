# Agent Instructions — HabitLoop Challenge Service

## Objective

Implement the **Challenge Service** in the existing HabitLoop repository. Per the architecture, it is responsible for **community challenges, invites, and participation**:

- Create and manage challenges with `private` or `public` visibility.
- Invite users to challenges; accept or reject invitations.
- Let users join a challenge with one of their activities and track their progress.
- Update progress automatically by **consuming `ActivityLogged` events from RabbitMQ**.

This is also the first service that consumes RabbitMQ events, so this task includes a small **messaging foundation** (Phase 0) that Analytics and Recommendation will reuse.

Work within the existing repository conventions. Implement, run, and test the service. Do not stop after generating files.

Source of truth: `habitloop-system-architecture.md` (Sections 4.3, 5, 6, 7, 12, 14). If this file and the architecture conflict, the architecture wins and you must report the conflict.

## 0. How to work (read first)

1. **Audit first.** Existing challenge-service files (if any) may be AI-generated and wrong or invented. Treat them as untrusted until verified against the real `user-service`, `activity-service`, `api-gateway`, `docker-compose`, and this document.
2. **Plan checkpoint.** After the inspection in Section 1, output a short plan, verdicts for any existing challenge-service files (KEEP / FIX / REPLACE / DELETE with evidence), the decisions you will rely on, every new dependency you want to add, and assumptions. **Wait for approval before editing any file.**
3. **Git rules.** Work on a branch `feature/challenge-service`. Commit at the end of each phase. Never push, force-reset, or rebase. Do not delete files without listing them and getting approval.
4. **Command safety.** Never run destructive database commands (drop, truncate, `sync({ force: true })`, `sync({ alter: true })`) except against the dedicated test database. Never touch other services' databases. Never purge or delete RabbitMQ queues outside test resources.
5. **Ambiguity rule.** If the repo gives no answer, choose the simplest option consistent with this document, document it, and list it under "Assumptions" in the final report.
6. **Phases** (run lint and tests after each, including the tests of any service you touched):
   - Phase 0: Messaging foundation (Section 3): RabbitMQ in Docker Compose, RabbitMQ publisher adapter in Activity Service, shared event conventions.
   - Phase 1: Inspection results, folder scaffold (shared folders copied from `user-service`), models, migrations/table setup.
   - Phase 2: Auth middleware, visibility policy, challenge CRUD, invites.
   - Phase 3: Join/leave, progress, `ActivityLogged` consumer, `ChallengeJoined` outbox publishing.
   - Phase 4: Remaining tests, gateway route update, Docker Compose, docs, end-to-end run, final report.
7. **Honesty.** Never claim a test, migration, endpoint, message flow, or integration passed unless you actually ran and verified it.

## 1. Inspect before editing

1. Inspect the repository structure and compare `user-service`, `activity-service`, `integration-service`, and `api-gateway`.
2. Read `user-service` and `activity-service`: `package.json`, Sequelize setup, models, middlewares (especially JWT auth), error handling, logging, environment variables, the outbox/publisher/relay implementation (reuse its pattern), and tests.
3. Read the **real** `ActivityLogged` event produced by Activity Service (fields, naming, `schemaVersion`) and any existing `docs/events.md`. Your consumer must match what is actually produced. Report mismatches with this document.
4. Read how the Activity Service REST API returns an activity (used to validate `activityId` when joining) and its response shape.
5. Check whether RabbitMQ already exists in Docker Compose or code, and whether Activity Service already has a RabbitMQ adapter.
6. Read the gateway `routeTable.js` and note the challenge routes currently defined.
7. Confirm the exact JWT contract (algorithm, secret/key source, `iss`, `aud`, claims `sub`, `tenantId`, `role`, exact role names).
8. Check whether User Service exposes a way to verify that a user belongs to a tenant. If it does, invites may use it; if not, see the limitation in Section 5.
9. Record the test framework and lint setup.

Use **ES Modules only** (`import`/`export`), with `.js` extensions on relative imports. No CommonJS.

## 2. Service boundaries and multi-tenancy

- Challenge Service owns its own database (for example `habitloop_challenges`) and tables. Never query or modify other services' tables.
- No cross-database foreign keys. `userId`, `tenantId`, and `activityId` are application-level UUIDs.
- All user-facing routes require JWT authentication. Derive `userId` (`sub`), `tenantId`, and `role` only from the verified token. Never trust body, query, or route tenant IDs.
- Never implement analytics, streaks, cohort insights, or recommendations here.

### Tenant model for challenges (decided)

- A challenge has an **owning tenant**. Participation records belong to the **participant's active tenant** and also store the challenge's owning tenant as a reference.
- Every query and mutation includes the authenticated `tenantId`, with these intentional, documented exceptions for **public challenges only**:
  1. Listing public challenges from other tenants (`scope=public`) returns a **read-only summary**.
  2. Reading a public challenge from another tenant returns the same summary.
  3. Joining a public challenge from another tenant creates a participation scoped to the caller's own tenant.
- A summary contains only: `id`, `title`, `description`, `visibility`, `startDate`, `endDate`, `targetCount`, `timezone`, `phase`, and `participantCount`. It never contains the creator's identity, invites, or any participant data.
- Private challenges from another tenant, and all participants/invites of another tenant, return `404`.
- Leaderboards are limited to participants **in the caller's own tenant**. Cross-tenant participant data is never exposed.

### Role rules (decided; use exact role names from User Service)

| Action | Regular member | Admin |
|---|---|---|
| Create `private` challenge | Yes (becomes creator) | Yes |
| Create or change to `public` | No (`403`) | Yes |
| Update / cancel / manage invites | Only own challenges | All challenges of own tenant |
| Join, leave, view own progress | Yes | Yes |
| See private challenge in own tenant | If creator, invited, or participating | All |

## 3. Messaging foundation (Phase 0)

### RabbitMQ in Docker Compose

- Add a RabbitMQ service (management image) to root Docker Compose with a health check, credentials from environment variables (placeholders only in `.env.example`), and AMQP/management ports consistent with the repo. Services that use it depend on it being healthy. Preserve all existing services and ports.

### Conventions (document them in `docs/events.md`; Analytics and Recommendation will reuse them)

- One durable **topic exchange** `habitloop.events`.
- Routing keys: `activity.logged` for `ActivityLogged`, `challenge.joined` for `ChallengeJoined`.
- Messages: JSON, persistent delivery, `content-type: application/json`, with message headers for correlation ID and `schemaVersion`. The body is the event envelope fields defined in the architecture (`eventId`, `eventType`, `schemaVersion`, `tenantId`, ...), only necessary fields.
- Each consumer owns a durable queue named `<service>.<event>` (for example `challenge-service.activity-logged`) bound to the exchange, with a **dead-letter exchange** `habitloop.events.dlx` and a dead-letter queue `<queue>.dlq`.
- Consumers use manual acknowledgements and a bounded prefetch. They acknowledge only after the database transaction commits.
- Delivery is at-least-once; consumers are idempotent using `eventId`.
- Use the `amqplib` package unless the repo already uses another AMQP library. **List it as a new dependency in your plan and wait for approval.**
- Place broker code in `services/messaging/` of each service. **Do not put it in `clients/`**, which must stay identical across services.

### RabbitMQ publisher adapter in Activity Service (minimal, allowed change)

- Add a `RabbitMqPublisher` implementing the existing `EventPublisher` interface, selected with an environment variable (for example `EVENT_PUBLISHER=rabbitmq|local`). The local log-only adapter remains available and stays the default for tests.
- Use publisher confirms. The outbox row is marked `published` only after the broker confirms. On broker errors the existing retry/backoff behavior applies.
- Assert the exchange idempotently on connect. Reconnect on connection loss.
- Make **no other change** to Activity Service behavior. Run its full test suite afterwards, add tests for the adapter, and report the result.

## 4. Folder structure and shared code (must match other services)

```
challenge-service/
├── logs/
├── src/
│   ├── clients/        └── consul.client.js     # SAME as other services
│   ├── config/         ├── db.js                # SAME as other services
│   │                   └── index.js             # SAME as other services
│   ├── controllers/
│   ├── middlewares/    ├── auth.middleware.js           # JWT verification (same contract as user-service)
│   │                   ├── correlationId.middleware.js  # SAME as other services
│   │                   └── validate.middleware.js       # SAME mechanism as other services
│   ├── models/
│   ├── routes/
│   ├── schema/
│   ├── services/       ├── policies/            # visibility and role policy
│   │                   ├── messaging/           # amqp connection, consumer, publisher, outbox relay
│   │                   └── activityApi.js       # REST call to Activity Service
│   └── utils/          ├── appError.js          # SAME as other services
│                       ├── logger.js            # SAME as other services
│                       └── token.js             # SAME as other services
├── tests/
├── .env.example
├── Dockerfile
├── package.json
└── README.md
```

- Verify against the real `user-service`. If it differs, the real tree wins; list differences in your plan.
- `clients/`, `config/`, and `utils/` stay **identical in structure, file names, exports, and behavior** to the other services. Copy the existing files; only env-driven values (service name, port, database name) may differ. Do not add, rename, or restructure files there.
- Service-specific code goes in the other folders. Do not put service-specific helpers in `utils/` or the Activity API helper in `clients/`.
- In the final report, `diff` each shared file against `user-service` and state whether it is identical.

## 5. Data models

Follow repository conventions (Sequelize). Tenant-owned tables include `tenantId` (UUID, required, indexed).

### Challenge

- `id` UUID PK; `tenantId` (owning tenant); `createdBy` (UUID, creator from JWT).
- `title`: required, 1–120 characters; `description`: optional, max 2000.
- `visibility`: enum `private` | `public`.
- `startDate`, `endDate`: DATEONLY (`YYYY-MM-DD`), inclusive, interpreted in `timezone`. `endDate` on or after `startDate`; maximum duration 366 days.
- `timezone`: IANA name, default `UTC`, validated.
- `targetCount`: integer 1–10000. A participant completes the challenge when their counted completions reach it.
- `status`: `active` | `cancelled`. `phase` (`upcoming` | `active` | `ended` | `cancelled`) is **computed** from dates and status, not stored.
- Timestamps. Indexes: `(tenantId, visibility)`, `(visibility, startDate)`.

### ChallengeInvite

- `id` UUID PK; `tenantId` (challenge owning tenant); `challengeId` FK; `invitedUserId`; `invitedBy`.
- `status`: `pending` | `accepted` | `rejected` | `revoked`. `respondedAt`, timestamps.
- Unique `(challengeId, invitedUserId)`. Index `(tenantId, invitedUserId, status)`.
- Invites are for users **in the same tenant** as the challenge. The accepting user's token `tenantId` must equal the invite's `tenantId`; otherwise `404`. Cross-tenant participation happens only through public challenges.
- The service cannot look up users in the User Service database. If User Service offers a membership lookup, validate the invitee through it. Otherwise accept the UUID as given and **document this as a limitation** (an invite to a non-existent or other-tenant user simply never becomes accepted).

### Participation

- `id` UUID PK; `tenantId` (participant's tenant); `challengeId` FK; `challengeTenantId` (owning tenant, reference only); `userId`; `activityId`.
- `status`: `joined` | `left`. `joinedAt`, `leftAt`.
- `progressCount`: integer, default 0. `lastCountedAt`, `completedAt` (set once when `progressCount` reaches `targetCount`).
- Unique `(challengeId, userId)` (rejoining reactivates the same row and keeps its count only if the challenge is still running; document the rule you implement). Indexes `(tenantId, userId, activityId, status)` for event matching, `(challengeId, tenantId)`.

### ProcessedEvent (consumer idempotency)

- `eventId` UUID PK, `consumer` (string), `processedAt`. Unique `(consumer, eventId)`.

### OutboxEvent

Same design as the Activity Service outbox (follow its implementation) for `ChallengeJoined`.

### Integrity

- Verify the parent challenge (with the visibility/tenant rules) before creating children.
- Use migrations if the repository uses them. No destructive schema sync. If `sequelize.sync()` is the convention, follow it and document its limits (including unique and composite indexes).

## 6. API

Base path `/api/v1`. Follow existing versioning, response shapes, and error conventions.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/challenges` | Create challenge |
| GET | `/challenges?scope=tenant\|public\|mine` | List (default `tenant`); paginated |
| GET | `/challenges/:id` | Get challenge (full for own tenant if visible; summary for another tenant's public challenge) |
| PATCH | `/challenges/:id` | Update `title`, `description`; dates/`targetCount`/`visibility`/`timezone` only while no participant has joined or before `startDate` |
| DELETE | `/challenges/:id` | Soft cancel (`status = cancelled`); idempotent; `204` |
| POST | `/challenges/:id/invites` | Invite a user (`invitedUserId`) |
| GET | `/challenges/:id/invites` | List invites (creator/admin) |
| DELETE | `/challenges/:id/invites/:inviteId` | Revoke a pending invite |
| GET | `/challenge-invites` | My invites (filter by `status`, default `pending`) |
| POST | `/challenge-invites/:inviteId/accept` | Accept an invite |
| POST | `/challenge-invites/:inviteId/reject` | Reject an invite |
| POST | `/challenges/:id/join` | Join with an `activityId` |
| POST | `/challenges/:id/leave` | Leave |
| GET | `/challenges/:id/progress` | My progress |
| GET | `/challenges/:id/participants` | Leaderboard of participants in the caller's tenant |

Requirements:

- Validate bodies, UUIDs, enums, dates, timezones, and pagination (`page` >= 1, `limit` 1–100, default 20). Reject unknown fields. Deterministic ordering (challenges `startDate DESC, id DESC`; leaderboard `progressCount DESC, completedAt ASC NULLS LAST, userId ASC`). Return `page`, `limit`, `total`.
- Status codes: `400` validation, `401` unauthenticated, `403` role not allowed, `404` missing or not visible (including cross-tenant private), `409` conflict (already participating, duplicate invite, cancelled/ended challenge), `500` generic.
- **Joining:**
  - Challenge must be `active` status and not `ended`.
  - `private`: caller needs an `accepted` invite, or be the creator.
  - `public`: any authenticated user.
  - Validate the activity: call Activity Service `GET /api/v1/activities/:id` with the caller's own `Authorization` header (through discovery or env URL, in `services/activityApi.js`). `404` from Activity means `404`/`400` here; unreachable means `503` with no internals leaked. The activity must be `active`.
  - Create the participation and a `ChallengeJoined` outbox row in **one transaction**.
- Accepting an invite does not auto-join; the user then calls join with an activity.
- Archived/cancelled challenges accept no new joins or invites.
- A user cannot read another user's participation or invites (`404`).

## 7. Progress from `ActivityLogged` events

Consumer on queue `challenge-service.activity-logged` (routing key `activity.logged`):

1. Validate the message against the real event schema. A malformed message is rejected **without requeue** (goes to the dead-letter queue) and logged safely.
2. In **one database transaction**: insert `ProcessedEvent(consumer, eventId)`. If it already exists, skip and acknowledge (duplicate delivery).
3. Select participations with `status = joined` matching **`tenantId = event.tenantId`, `userId = event.userId`, `activityId = event.activityId`**, joined to challenges whose `status = active`.
4. Count the event only if: `event.status === "completed"`; `occurredAt >= participation.joinedAt`; and the event's local date in the challenge `timezone` is within `[startDate, endDate]`. `missed` events are ignored.
5. Increment `progressCount` atomically (a single `UPDATE ... SET progressCount = progressCount + 1`, not read-modify-write), set `lastCountedAt`, and set `completedAt` the first time the count reaches `targetCount`.
6. Commit, then acknowledge. Transient failures (database errors) lead to a limited retry (for example by a retry-count header with requeue/delay) and then the dead-letter queue. Never acknowledge before commit. Never lose a message silently.
7. Count rule: every counted `completed` log adds 1 (no per-day cap). Document this and the late-join rule.

Other requirements:

- Reconnect to RabbitMQ automatically after connection loss with backoff, and resume consuming. The HTTP API stays up if the broker is down; `/health` reports broker status without failing liveness.
- Graceful shutdown: stop consuming, finish in-flight messages, stop the outbox relay, close the channel/connection and Sequelize.
- Consumers are idempotent: processing the same `eventId` twice changes progress once.

### `ChallengeJoined` publishing

- Written to the outbox in the same transaction as the participation. A relay (same pattern as Activity Service) publishes it to RabbitMQ through the `RabbitMqPublisher` with routing key `challenge.joined` and marks it `published`. Payload: `eventId`, `eventType`, `schemaVersion`, `tenantId`, `challengeId`, `userId`, `activityId`, `joinedAt`. Local adapter available for tests.
- Document at-least-once delivery.

## 8. Security and operations

- Protect all routes with JWT authentication (pinned algorithm; verify `iss`/`aud` if used; reject tokens missing valid `sub`/`tenantId`).
- Enforce tenant isolation and visibility in a central policy module, and test it. No route may query challenge data without going through it.
- Never log tokens, authorization headers, secrets, or broker credentials. Follow existing Winston redaction conventions. Preserve correlation IDs (also from message headers into consumer logs).
- Credentials come from environment variables; no committed `.env`. `.env.example` placeholders: `RABBITMQ_URL`, `EVENT_PUBLISHER`, exchange/queue names, `ACTIVITY_SERVICE_URL`, consumer prefetch and retry limits, plus the usual service/database/JWT variables.
- `GET /health` consistent with other services, including database and broker status without exposing secrets.
- Database and broker errors return generic responses (no SQL, hostnames, or credentials).
- Request body size limit.

## 9. Required tests and execution

Use the repository's existing test framework, a dedicated test database, and isolated data; clean up afterwards. Sign test JWTs with the test secret and real claim names. Mock the Activity Service with a small HTTP server. For consumer tests, either use a real RabbitMQ test container if available or test the message-handling function directly with the broker mocked, and say which you used.

Add automated tests for:

1. Valid challenge creation; validation errors (dates, timezone, target, unknown fields); regular member cannot create or change to `public` (`403`).
2. Listing by scope: `tenant` (visibility rules per role), `mine`, and `public` (summary only, never creator or participants); pagination bounds and deterministic ordering.
3. Private challenge of another tenant returns `404` for get, join, invites, progress, and participants.
4. Public challenge of another tenant: summary only; join succeeds with a participation scoped to the caller's tenant; leaderboard shows only the caller's tenant participants.
5. Update/cancel: creator and admin allowed, other members `404`/`403`; restricted-field rules; cancel is idempotent.
6. Invites: create, duplicate (`409`), revoke, list by owner; invitee sees only own invites; accept/reject; another user or another tenant gets `404`; cannot accept revoked invite.
7. Join rules: private requires accepted invite (creator exempt); activity validation (mock `404`, mock unreachable `503`, archived activity); already joined (`409`); cancelled/ended challenge (`409`); leave and rejoin behavior as implemented.
8. Missing, malformed, expired, wrong-signature, wrong-algorithm, and missing-`tenantId` JWTs rejected.
9. Join creates participation and outbox row in one transaction; neither exists if the insert fails.
10. Consumer: a `completed` event inside the date window increments progress once; `missed` is ignored; events outside the window, before `joinedAt`, for another tenant/user/activity, or for cancelled challenges are ignored; reaching `targetCount` sets `completedAt` once.
11. Consumer idempotency: the same `eventId` delivered twice (and concurrently) increments once.
12. Consumer timezone boundary: an event near midnight counts on the correct local date.
13. Malformed message goes to the dead-letter path without requeue; transient database error is retried then dead-lettered; message is acknowledged only after commit.
14. Outbox relay for `ChallengeJoined`: published on success, retried on failure, `failed` after the maximum attempts.
15. `RabbitMqPublisher` in Activity Service: publishes with the right routing key and persistent flag, marks outbox rows only after confirmation, and leaves rows pending on failure.
16. Safe handling of database and broker errors without leaking secrets; health endpoint; graceful shutdown.

Actually run and report:

- Lint/format checks, if configured, for every service you touched.
- Unit and integration/API tests for Challenge Service and the Activity Service, with passed/failed/skipped counts and coverage if configured.
- Migrations or table setup.
- Service startup, `GET /health`, and RabbitMQ connectivity (exchange, queue, and DLQ exist; check with the management UI/CLI and show the commands).
- The real end-to-end flow through the API Gateway with Docker Compose and `EVENT_PUBLISHER=rabbitmq`: login, create an activity, create a public and a private challenge, invite and accept, join with the activity, record a completed log, and confirm `progressCount` increments **once** (also after redelivery or after stopping and restarting the consumer); confirm the `ChallengeJoined` message reaches the exchange.

If a check cannot run because a dependency is unavailable, report the exact blocker and command/output. Never mark it passed if it was not run.

## 10. Gateway, Docker Compose, and documentation

- **Gateway route update (minimal, allowed):** add to `routeTable.js` the routes in Section 6 not yet present (`/api/v1/challenges/:id`, `/:id/invites`, `/:id/invites/:inviteId`, `/:id/join`, `/:id/leave`, `/:id/progress`, `/:id/participants`, `/api/v1/challenge-invites`, `/api/v1/challenge-invites/:inviteId/accept|reject`) with the right methods and `jwt` auth. Keep `/internal/*` blocked. Run the gateway tests afterwards. Make no other gateway change.
- Add the Challenge Service and its database to root Docker Compose, along with RabbitMQ, preserving existing services, ports, and networks. Do not break User, Activity, Integration, or Gateway configuration.
- Update the README: responsibility and boundaries; environment variables (placeholders only); database setup; install/run commands; endpoints with sample requests/responses; visibility and role rules; the tenant exceptions for public challenges; invite limitations; progress counting rules (completed only, timezone, window, no per-day cap); messaging topology, retry and dead-letter behavior; outbox behavior and limitations; test commands and actual results; assumptions.
- Create or update `docs/events.md` with the event catalogue (`ActivityLogged`, `ChallengeJoined`, `IntegrationEventReceived`), routing keys, exchange/queue/DLQ naming, and the consumer rules.

## 11. Out of scope

- Analytics, streak, cohort, and recommendation logic. No notifications or emails for invites.
- User lookup by email or username, and cross-tenant invites.
- Frontend UI.
- Real AWS deployment (Amazon MQ, ECS, and so on). Do not claim it is complete because the service runs locally.
- Changes to User Service. Changes to Activity Service **only** for the RabbitMQ publisher adapter and its tests. Changes to the gateway **only** for routes.
- Replacing the existing database, logging, tracing, or messaging architecture.

## 12. Definition of done

- Challenge Service follows project conventions and uses ES Modules; `clients/`, `config/`, and `utils/` match the other services apart from env-driven values.
- Challenges, invites, participations, processed events, and outbox rows persist in its own database.
- JWT authentication, role rules, visibility policy, and tenant isolation are enforced; public-challenge exceptions are limited to summaries and joining.
- All required endpoints work; joining validates the activity and publishes `ChallengeJoined` through the outbox.
- The `ActivityLogged` consumer updates progress correctly and idempotently, with dead-letter handling and reconnection.
- RabbitMQ is in Docker Compose; Activity Service can publish through RabbitMQ and still passes its tests.
- Gateway routes updated; the real end-to-end flow works.
- Automated tests are added and executed; service starts and `/health` works.
- Documentation (including `docs/events.md`) is updated; existing services remain intact.

## 13. Final report

Report:

1. Files created/modified (all services), plus the `diff` result for each shared file against `user-service`.
2. Verdicts on any pre-existing challenge-service files.
3. Models and endpoints implemented.
4. Tenant-isolation approach, role rules, and the public-challenge exceptions.
5. Messaging implementation: topology, publisher adapter, consumer behavior, retry/dead-letter handling, and limitations.
6. Mismatches found between this document and the real `ActivityLogged` event or other services.
7. New dependencies added and Docker Compose changes.
8. Exact commands executed.
9. Test results with passed/failed/skipped counts.
10. Assumptions made.
11. Blockers and remaining work.

Be factual. Never claim a test, migration, endpoint, message flow, or integration passed unless you actually ran and verified it.