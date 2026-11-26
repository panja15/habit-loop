# Agent Instructions — HabitLoop Recommendation Service (TypeScript)

## Objective

Implement the **Recommendation Service** in the existing HabitLoop repository, written in **TypeScript** following the conventions established by the Analytics Service. Per the architecture, it is responsible for **personalized activity frequency and timing recommendations**:

- Generate explainable, rule-based recommendations for a user's activities from the user's activity schedule (Activity Service API) and completion patterns (Analytics Service API).
- Store recommendations in its own PostgreSQL database and let the user **accept them as actions**: applying a recommendation updates the activity's schedule through the Activity Service API, as the user.
- Consume `ActivityLogged` events to track when a user's recommendations become stale.

This is the last core business service. It is read-heavy, has no outbox, and publishes no events.

Work within the existing repository conventions. Implement, run, and test the service. Do not stop after generating files.

Source of truth: `habitloop-system-architecture.md` (Sections 4.6, 5, 6, 7, 12, 14), `docs/events.md`, and the Analytics Service source as the TypeScript reference (`docs/typescript-conventions.md`, if present, is a draft that must agree with that source). If this file and the architecture conflict, the architecture wins and you must report the conflict.

## 0. How to work (read first)

1. **Audit first.** Existing recommendation-service files (if any) may be AI-generated and wrong or invented. Treat them as untrusted until verified against the real `user-service`, `activity-service`, `analytics-service`, `api-gateway`, `docker-compose`, and this document.
2. **Prerequisite check.** This service needs: the Analytics Service running with `/analytics/timing` and `/analytics/trends`; the Activity Service with `GET /api/v1/activities/:id` (including its schedule) and `PUT /api/v1/activities/:id/schedule`; and RabbitMQ with the conventions in `docs/events.md`. If any is missing or behaves differently from this document, **stop and report**. Do not rebuild other services.

   `docs/typescript-conventions.md` may be a **draft** (written from the Analytics specification) or may be missing. The **Analytics Service source code is the reference**. If the document is missing, do not stop: derive the conventions from the Analytics code and create the file. If it exists, compare it with the Analytics code and report and fix any difference (the code wins).
3. **Plan checkpoint.** After the inspection in Section 1, output a short plan, verdicts for any existing recommendation-service files (KEEP / FIX / REPLACE / DELETE with evidence), the decisions you will rely on, every new dependency (with versions), and assumptions. **Wait for approval before editing any file.**
4. **Git rules.** Work on a branch `feature/recommendation-service`. Commit at the end of each phase. Never push, force-reset, or rebase. Do not delete files without listing them and getting approval.
5. **Command safety.** Never run destructive database commands (drop, truncate, `sync({ force: true })`, `sync({ alter: true })`) except against the dedicated test database. Never touch other services' data. Never purge RabbitMQ queues outside test resources. Never change schedules of real data from tests; use isolated test data.
6. **Ambiguity rule.** If the repo gives no answer, choose the simplest option consistent with this document, document it, and list it under "Assumptions" in the final report.
7. **Phases** (run typecheck, lint, and tests after each):
   - Phase 1: Inspection, TypeScript project setup (from the Analytics reference), TS ports of the shared folders, Sequelize models, migrations/table setup, config, bootstrap, health.
   - Phase 2: Auth middleware, Analytics/Activity API helpers, the rule engine (pure functions).
   - Phase 3: Generation (refresh), list/get, dismiss, apply.
   - Phase 4: `ActivityLogged` consumer and staleness, remaining tests, gateway routes, Docker Compose, docs, end-to-end run, final report.
8. **Honesty.** Never claim a test, typecheck, endpoint, message flow, or integration passed unless you actually ran and verified it.

## 1. Inspect before editing

1. Inspect the repository structure and compare `user-service`, `activity-service`, `analytics-service` (the TypeScript reference), and `api-gateway`.
2. Read the Analytics Service and `docs/typescript-conventions.md` (if it exists; it may be a draft or absent): `tsconfig` files, scripts, Express request typing, validation typing, shared-folder ports, Dockerfile, test setup, consumer code and messaging conventions.
3. Read `user-service` and `activity-service` for the Sequelize setup, models, migrations approach (or `sync` convention), JWT middleware, error handling, logging, and tests. Sequelize is not yet typed in any TypeScript service, so you will define that convention (Section 2).
4. Read the **real** Activity Service API contract: activity detail response (including schedule fields and shapes), list endpoint and pagination, `PUT /schedule` request/response and validation rules (frequency enum, ISO weekdays 1–7, `HH:mm`, IANA timezone, dates). Your merge and apply logic must match what is implemented.
5. Read the **real** Analytics Service API contract: `/analytics/timing` and `/analytics/trends` request parameters and response shapes (UTC hours, ISO weekdays, date ranges, `granularity`, `activityId`), and its error shapes.
6. Read the real `ActivityLogged` payload and `docs/events.md`.
7. Read the gateway `routeTable.js`/`routeTable.ts` and note the recommendation routes currently defined.
8. Confirm the JWT contract (algorithm, secret/key source, `iss`, `aud`, claims `sub`, `tenantId`, `role`, exact role names), the Node version, lint setup, and test framework.
9. Check Docker Compose for PostgreSQL, RabbitMQ, Analytics, and Activity services, ports, and health checks.

## 2. TypeScript requirements

Follow the Analytics Service (and `docs/typescript-conventions.md`, once verified against it) exactly (strict mode with the same flags, `module`/`moduleResolution` `NodeNext`, relative imports keep the `.js` extension, `typecheck`/`build`/`start`/`dev`/`lint`/`test` scripts, multi-stage Dockerfile running `dist/`, no `any`, no `@ts-ignore`, `@ts-expect-error` only with justification, no unjustified non-null assertions or double casts). If the conventions document and this file differ, report it and ask.

Additional requirements for this service:

- **Shared folders `clients/`, `config/`, `utils/`:** TypeScript ports identical to the Analytics Service's ports (same file names, exports, behavior). Because both are TypeScript now, `diff` them against the Analytics ports and report the result. Only env-driven values and `config/db.ts` may differ. **Intentional difference:** `config/db.ts` creates a Sequelize instance (as in `user-service`), not a DynamoDB client. Do not add files to these folders.
- **Sequelize typing convention (you define it):** use `Model<InferAttributes<T>, InferCreationAttributes<T>>`, declare model fields with the `declare` keyword (so class fields do not shadow Sequelize accessors), type associations and transactions, and type raw queries. Do not use `any`. Document this convention, including pitfalls found, in a new "Sequelize" section of `docs/typescript-conventions.md`. The remaining JavaScript services will be migrated using it.
- Runtime validation of every boundary: HTTP bodies/queries, environment variables, RabbitMQ messages, **and responses from the Analytics and Activity services**. Derive or write matching types. Use the same validation library as the Analytics Service.
- Type `req.auth` (`userId`, `tenantId`, `role`) through the same Express augmentation as the Analytics Service.
- The rule engine is **pure functions over typed inputs and outputs** (no I/O), so it can be tested exhaustively.
- Migrations: follow the approach used by the other services (they may remain JavaScript if the tooling requires it; document this). No destructive schema sync.

## 3. Service boundaries and multi-tenancy

- Recommendation Service owns its own PostgreSQL database (for example `habitloop_recommendations`) and tables. It must **not** read the Analytics DynamoDB tables or other services' databases. It gets analytics through the Analytics REST API and schedules through the Activity REST API.
- No cross-database foreign keys. `userId`, `tenantId`, and `activityId` are application-level UUIDs.
- All routes require JWT authentication. Derive `userId` (`sub`), `tenantId`, and `role` only from the verified token. Never trust body, query, or route identifiers for authorization.
- **Every query includes both `tenantId` and `userId` from the token.** Recommendations are private to the user: all roles, including admins, see only their own. Another user's recommendation returns `404`.
- **Token usage rule:** the caller's `Authorization` header is forwarded **only** to the Analytics Service and the Activity Service, and only for requests made during that caller's HTTP request. Never store tokens, never use them in the event consumer or background work, never log them, and never forward them anywhere else.
- Do not implement analytics computation, schedule storage, or challenge logic here.

## 4. Folder structure

```
recommendation-service/
├── logs/
├── src/
│   ├── clients/        └── consul.client.ts     # TS port of the shared file
│   ├── config/         ├── db.ts                # Sequelize instance (intentional difference)
│   │                   └── index.ts             # TS port of the shared file
│   ├── controllers/
│   ├── middlewares/    ├── auth.middleware.ts
│   │                   ├── correlationId.middleware.ts  # TS port
│   │                   └── validate.middleware.ts       # TS port
│   ├── models/         # Sequelize models + associations
│   ├── routes/
│   ├── schema/         # validation: HTTP input, upstream responses, event messages
│   ├── services/       ├── recommendation.service.ts    # generation (refresh), list, get, dismiss
│   │                   ├── apply.service.ts             # apply flow
│   │                   ├── rules/                       # pure rule engine
│   │                   ├── analyticsApi.ts              # REST calls to Analytics
│   │                   ├── activityApi.ts               # REST calls to Activity
│   │                   └── messaging/                   # amqp connection and consumer
│   ├── types/          # Express augmentation, DTOs, event and upstream types
│   ├── utils/          ├── appError.ts          # TS port
│   │                   ├── logger.ts            # TS port
│   │                   └── token.ts             # TS port (verification side only)
│   ├── app.ts
│   └── server.ts
├── migrations/         # per repository convention
├── scripts/            # demo data seeding script
├── tests/
├── tsconfig.json
├── tsconfig.build.json
├── .env.example
├── Dockerfile
├── package.json
└── README.md
```

- Verify against the Analytics and `user-service` trees; the real trees win. Report differences.
- Do not put the Analytics/Activity HTTP helpers or broker code in `clients/`, and do not put service-specific helpers in `utils/`.

## 5. Data models

Sequelize, typed per Section 2. Tenant-owned tables include `tenantId` (UUID, required, indexed).

### Recommendation

- `id` UUID PK; `tenantId`; `userId`; `activityId`.
- `type`: enum `timing_shift` | `frequency_reduce` | `days_adjust`.
- `status`: enum `pending` | `applying` | `applied` | `dismissed` | `superseded` | `expired`.
- `title` (short), `reason` (human-readable explanation), `confidence` (`low` | `medium` | `high`).
- `evidence`: JSON (the numbers behind the suggestion).
- `proposedSchedule`: JSON, only the schedule fields that change (`frequency`, `daysOfWeek`, `timeOfDay`, `timezone`).
- `scheduleSnapshot`: JSON, the activity's schedule as it was when the recommendation was generated (used to detect conflicts when applying).
- `contentHash`: string, hash of `type` + `proposedSchedule` (avoids churn when regenerating the same suggestion).
- `generatedAt`, `expiresAt`, `respondedAt`, `applyingAt`, `appliedAt`, timestamps.
- Indexes: `(tenantId, userId, status)`, `(tenantId, userId, activityId)`. **Partial unique index** on `(tenantId, userId, activityId, type)` where `status = 'pending'` so only one pending recommendation per activity and type exists. (If `sequelize.sync()` is the convention, state how you create the partial index.)

### RecommendationState

- Unique `(tenantId, userId, activityId)`; `eventsSinceGeneration` (integer, default 0), `lastEventAt`, `lastGeneratedAt`.

### ProcessedEvent

- `eventId` UUID, `consumer` string; unique `(consumer, eventId)`; `processedAt`.

### Integrity

- Use transactions for multi-record operations. Recommendations never reference rows in other services' databases.

## 6. Rule engine (pure, deterministic, explainable)

Location: `services/rules/`. No network, database, clock, or randomness inside the rules; pass `now` and all data in. Every recommendation includes `reason` (plain language), `evidence` (numbers), `confidence`, and a minimal `proposedSchedule`. All numeric thresholds are named constants overridable by environment variables, with the defaults below.

### Inputs per activity

- The current schedule from the Activity Service (frequency, `daysOfWeek`, `timeOfDay`, `timezone`, dates). **Activities without a schedule, archived activities, or schedules whose `endDate` has passed get no recommendations** (report the reason in the response metadata).
- Timing data from Analytics: completed counts by **UTC hour** and **ISO weekday** (all-time for that activity).
- Completion data from Analytics trends for the last 30 days (UTC days): `completed` and `missed` sums, `completionRate`.

### Minimum data

- At least `MIN_COMPLETIONS = 10` completed logs for the activity; otherwise return an "insufficient data" result that tells how many more completions are needed. Never invent recommendations from sparse data.

### Rules

1. **`timing_shift`**: find the UTC hour with the most completions (ties: the earliest hour). Require its share of all completions >= `TIMING_MIN_SHARE = 0.30`. Convert that hour to the schedule's `timezone` (use `Intl`, no new date library unless approved; document daylight-saving behavior: the conversion uses the offset at generation time). If the schedule has no `timeOfDay`, or the converted hour differs from the scheduled hour by >= `TIMING_MIN_DIFF_HOURS = 2` (circular distance over 24 hours), propose `timeOfDay = "HH:00"` in the schedule's timezone. Confidence: `high` if share >= 0.5, `medium` if >= 0.4, otherwise `low`.
2. **`frequency_reduce`**: if the schedule is `daily` and the last-30-day completion rate is below `LOW_RATE = 0.50` (with at least 14 recorded events in that window), propose `frequency = custom` with the `REDUCED_DAYS = 4` ISO weekdays that have the most completions (ties: lower weekday first, result sorted ascending). Confidence by how far below the threshold.
3. **`days_adjust`**: for `weekly`/`custom` schedules, compare completions on scheduled weekdays with unscheduled weekdays. If a scheduled weekday has fewer than half the completions of the average scheduled weekday and an unscheduled weekday has more completions than that weakest scheduled weekday, propose swapping the weakest scheduled day for the strongest unscheduled day. Keep the number of scheduled days unchanged; result sorted ascending.
- At most one recommendation per type per activity. A proposed schedule identical to the current schedule is dropped.
- Document the data limits: analytics are UTC-based; weekday/hour distributions are all-time while completion rate is the last 30 days; weekly schedules are not penalized by the streak logic here.

## 7. API

Base path `/api/v1/recommendations`. Follow existing versioning, response shapes, and error conventions. All routes require JWT authentication.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/recommendations?status=pending&activityId=` | List the caller's recommendations (default `pending`, unexpired); paginated; response `meta` includes `stale`, `lastGeneratedAt` |
| GET | `/recommendations/:id` | Get one of the caller's recommendations |
| POST | `/recommendations/refresh` | Generate recommendations now (optional body `{ activityId }`) |
| POST | `/recommendations/:id/apply` | Apply the proposed schedule through the Activity Service |
| POST | `/recommendations/:id/dismiss` | Dismiss a pending recommendation |

Requirements:

- Validate bodies, UUIDs, enums, and pagination (`page` >= 1, `limit` 1–100, default 20); reject unknown fields. Deterministic ordering (`generatedAt DESC, id DESC`).
- Status codes: `400` validation, `401` unauthenticated, `404` missing or not the caller's, `409` conflict, `422` if the Activity Service rejects the proposed schedule as invalid, `429` for refresh cooldown, `503` upstream unavailable, `500` generic (no internals).
- `GET` never generates or changes data. `stale` is `true` when the user has never had a generation, or `eventsSinceGeneration >= STALE_EVENT_THRESHOLD` (default 5), or `lastGeneratedAt` is older than `REGEN_TTL_HOURS` (default 24). The frontend calls `refresh` when `stale`.
- Recommendations expire `RECOMMENDATION_TTL_DAYS` (default 14) after generation. Expired recommendations are excluded from default listings and cannot be applied (`409`); mark them `expired` lazily.

### Refresh (generation)

1. Enforce a per-user cooldown (`REFRESH_COOLDOWN_SECONDS`, default 60) using `lastGeneratedAt`; within the cooldown, return the stored recommendations with `meta.cooldown = true` (status `200`, or `429` if you prefer, but document the choice).
2. Using the caller's `Authorization` header: list the caller's active activities from the Activity Service (or just `activityId` if given; cap at `MAX_ACTIVITIES = 50`), fetch each activity's detail and schedule, then call the Analytics `/timing` and `/trends` (last 30 days) for each, with bounded concurrency (for example 5), timeouts, one retry on network errors for `GET`s, and propagation of the correlation ID.
3. A failure for one activity must not fail the whole refresh: collect per-activity errors in `meta.errors` (activity ID and a safe reason) and continue. If **all** upstream calls fail because a service is down, return `503`.
4. Run the rule engine. In one transaction per activity: for each type, if a `pending` recommendation exists with the same `contentHash`, keep it (refresh `expiresAt` only if you decide to, and document it); if it exists with a different hash, mark it `superseded` and insert the new one; if a rule no longer applies, mark the old pending one `superseded`. Handle unique-index conflicts from concurrent refreshes by re-reading instead of failing.
5. Update `RecommendationState` (`lastGeneratedAt = now`, `eventsSinceGeneration = 0`) for each processed activity.
6. Return the resulting recommendations plus `meta` (insufficient-data reasons per activity, errors, `generatedAt`).

### Apply

1. Atomically claim the recommendation: `UPDATE ... SET status = 'applying', applyingAt = now WHERE id = ? AND tenantId = ? AND userId = ? AND (status = 'pending' OR (status = 'applying' AND applyingAt < now - APPLY_LOCK_SECONDS))`. If nothing is claimed: `404` if it does not exist for the caller; `200` with the existing record if already `applied` (idempotent); `409` for other states (`dismissed`, `superseded`, `expired`, or `applying` by another request).
2. Fetch the activity and its current schedule from the Activity Service with the caller's token. If the activity is gone or archived, mark the recommendation `superseded` and return `409`. If the current schedule differs from `scheduleSnapshot`, mark it `superseded` and return `409` with code `RECOMMENDATION_OUTDATED` (the user should refresh).
3. Build the full schedule: current schedule with `proposedSchedule` fields overlaid (keep `startDate` and `endDate`), then call `PUT /api/v1/activities/:id/schedule` with the caller's token. Never send fields the Activity Service does not accept.
4. On success mark `applied` (`appliedAt`, `respondedAt`) and return the updated recommendation and the new schedule. On `400` from Activity map to `422` and revert the recommendation to `pending`. On `404`, treat as in step 2. On `5xx`, timeout, or unreachable: revert to `pending` and return `503`. Always release the `applying` claim.
5. Applying changes only the activity's schedule through its own API; this service never writes other services' data.

### Dismiss

- `pending` -> `dismissed` (`respondedAt`); repeating the call on a `dismissed` recommendation is idempotent (`200`); other states return `409`. A dismissed recommendation is not recreated unless its `contentHash` changes (store the hash so identical suggestions do not reappear after dismissal; document the rule).

## 8. `ActivityLogged` consumer (staleness only)

The service cannot compute recommendations in the background because it has no user token and must not store one. The consumer only keeps track of when recommendations are outdated.

- Queue `recommendation-service.activity-logged`, bound to `habitloop.events` with routing key `activity.logged`, with a dead-letter exchange/queue, manual acknowledgements, and bounded prefetch, following `docs/events.md` and the Analytics consumer pattern.
- Validate the message strictly (real event schema). Malformed messages are rejected **without requeue** (dead-letter queue) and logged safely.
- In **one transaction**: insert `ProcessedEvent(consumer, eventId)` (skip and acknowledge on duplicate); then atomically upsert `RecommendationState` for `(tenantId, userId, activityId)` incrementing `eventsSinceGeneration` and setting `lastEventAt` using a single atomic SQL statement (for example `INSERT ... ON CONFLICT ... DO UPDATE SET eventsSinceGeneration = eventsSinceGeneration + 1`), typed and parameterized.
- Acknowledge only after commit. Transient errors are retried with limited attempts and then dead-lettered. Reconnect to RabbitMQ with backoff; the HTTP API stays available if the broker is down and `/health` reports broker status.
- Graceful shutdown: stop consuming, finish in-flight messages, close channel/connection and Sequelize.
- Broker code lives in `services/messaging/`.

## 9. Security and operations

- JWT authentication on every route (pinned algorithm; verify `iss`/`aud` if used; reject tokens missing valid `sub`/`tenantId`).
- Enforce user and tenant scoping in the data-access layer, not only in controllers; test it.
- Upstream calls: configurable base URLs (Consul discovery through the existing pattern or env URLs), timeouts, validated responses, and generic error mapping. Never expose upstream URLs, stack traces, or tokens in responses.
- Never log tokens, authorization headers, secrets, or credentials. Follow existing Winston redaction and correlation-ID conventions.
- Credentials from environment variables; no committed `.env`. `.env.example` placeholders: `ANALYTICS_SERVICE_URL`, `ACTIVITY_SERVICE_URL`, `RABBITMQ_URL`, queue/exchange names, rule thresholds, TTL/cooldown/stale settings, concurrency and timeout limits, plus the usual service/database/JWT variables.
- `GET /health` consistent with other services, including database and broker status without exposing secrets.
- Request body size limit; error middleware returns the shared error shape.

## 10. Required tests and execution

Use the repository's existing test framework running TypeScript tests (as in the Analytics Service), a dedicated test database, and isolated data; clean up afterwards. Sign test JWTs with the test secret and real claim names. Mock the Analytics and Activity services with small HTTP servers (with realistic payloads taken from their real contracts). State whether RabbitMQ is real or the consumer handler is called directly.

Add automated tests for:

1. **Type and build health:** `npm run typecheck` and `npm run build` succeed with zero errors; no `any` or `@ts-ignore`.
2. Ported shared files behave like the Analytics ports (error shape, logger fields and redaction, token verification, correlation ID, config validation).
3. **Rule engine (table-driven, pure):** insufficient data (with the number of missing completions); `timing_shift` thresholds, ties, circular hour distance, no existing `timeOfDay`, timezone conversion (including a half-hour offset zone and daylight-saving behavior as documented), confidence levels; `frequency_reduce` conditions and weekday selection with ties; `days_adjust` swap logic and sorted output; no recommendation when the proposal equals the current schedule; no schedule, archived, or ended activities.
4. Refresh: creates recommendations from mocked upstreams; unchanged content keeps the existing pending row; changed content supersedes the old one; a rule that no longer applies supersedes; a failure for one activity is reported in `meta.errors` while others succeed; all upstreams down returns `503`; cooldown respected; concurrent refreshes do not create duplicates (partial unique index).
5. Apply: success updates the schedule through the mocked Activity Service with the correct merged body (start/end dates preserved) and marks `applied`; repeated apply is idempotent; outdated schedule returns `409 RECOMMENDATION_OUTDATED` and marks `superseded`; Activity `400` becomes `422` and the recommendation stays `pending`; Activity `5xx`/timeout becomes `503` and the recommendation stays `pending`; concurrent applies result in exactly one `PUT`; a stale `applying` claim can be re-claimed; expired, dismissed, and superseded recommendations return `409`.
6. Dismiss: success, idempotency, invalid states, and no re-creation of a dismissed suggestion with the same `contentHash`.
7. **Isolation:** another user in the same tenant and a user in another tenant (same IDs where possible) get `404` for get/apply/dismiss and see empty lists; admins also see only their own; no endpoint accepts a user or tenant identifier from the request.
8. **Token handling:** the caller's `Authorization` header reaches only the mocked Analytics and Activity services during the request; it is never persisted, never present in logs (assert against captured logs), and never used by the consumer.
9. Missing, malformed, expired, wrong-signature, wrong-algorithm, and missing-`tenantId` JWTs rejected.
10. List/get: pagination bounds, deterministic ordering, `stale` computation (never generated, event threshold, TTL), expired exclusion; GET never changes data.
11. Consumer: increments `eventsSinceGeneration` once per `eventId` (duplicate and concurrent deliveries); malformed message dead-lettered without requeue; transient error retried then dead-lettered; acknowledged only after commit; refresh resets the counter.
12. Upstream response validation: unexpected Analytics/Activity payloads are rejected safely (no crash, no leaked data).
13. Safe handling of database, broker, and upstream errors without leaking secrets; health endpoint; graceful shutdown; broker reconnection.

Actually run and report:

- `npm run typecheck`, `npm run build`, lint/format checks, and all tests, with passed/failed/skipped counts and coverage if configured.
- Migrations or table setup against the test and development databases (show the commands).
- Service startup from the **built** output (`node dist/...`) and from Docker, and `GET /health`.
- RabbitMQ connectivity: queue, binding, and dead-letter queue exist (show the commands).
- The real end-to-end flow through the API Gateway with Docker Compose (use `scripts/seedDemoData.ts`, which uses only public APIs through the gateway): log in, create an activity with a daily schedule at one hour, record at least 10 completed logs (past `occurredAt` values) clustered around a different hour, wait for Analytics to consume them, call `refresh`, confirm a `timing_shift` recommendation with sensible evidence, `GET` it, `apply` it, then confirm through the Activity Service that the schedule changed; confirm that applying again is idempotent; record more logs and confirm `stale` becomes `true`; confirm dismissal works on another recommendation.
- A check of the database rows (for example `psql` queries) showing tenant and user scoping and the partial unique index.

If a check cannot run because a dependency is unavailable, report the exact blocker and command/output. Never mark it passed if it was not run.

## 11. Gateway, Docker Compose, and documentation

- **Gateway route update (minimal, allowed):** make sure the gateway routes `GET /api/v1/recommendations`, `GET /api/v1/recommendations/:id`, `POST /api/v1/recommendations/refresh`, `POST /api/v1/recommendations/:id/apply`, and `POST /api/v1/recommendations/:id/dismiss` to this service with `jwt` auth and only these methods. Keep `/internal/*` blocked. Run the gateway tests afterwards. Make no other gateway change.
- Add the Recommendation Service and its database to root Docker Compose with correct `depends_on`/health checks (PostgreSQL, RabbitMQ, Analytics, Activity), preserving existing services, ports, and networks. Do not break other services' configuration.
- Update the README: responsibility and boundaries; TypeScript setup and scripts; environment variables (placeholders only); database setup and migrations; run/build/test commands; endpoints with sample requests/responses; the rule definitions and thresholds with the data limitations; the apply flow and its failure behavior; staleness design and why the consumer does not compute; token-forwarding rule; messaging topology and retry/dead-letter behavior; test commands and actual results; assumptions.
- Update `docs/typescript-conventions.md` with the Sequelize section (Section 2). Update `docs/events.md` only if you find inaccuracies, and report them.

## 12. Out of scope

- Machine learning, personalization beyond the rules above, and A/B testing.
- Notifications or emails, automatic application of recommendations, and background generation (it would need a service credential for Analytics, which does not exist).
- Service-to-service authentication, changes to Analytics (for example per-date timing queries), and per-user timezone support.
- Frontend UI.
- Real AWS deployment (ECS, RDS, Amazon MQ, CloudWatch). Do not claim AWS deployment is complete because the service runs locally.
- Converting other services to TypeScript.
- Changes to other services, except the minimal gateway route update above. If an upstream contract differs from this document, adapt to the real contract and report it; do not modify Activity or Analytics unless a real compatibility problem requires a minimal, explained change.

## 13. Definition of done

- The Recommendation Service is written in strict TypeScript, builds to `dist/`, typechecks with zero errors, and follows the conventions of the Analytics Service; shared folders are equivalent TypeScript ports (with the documented `db.ts` difference); the Sequelize typing convention is documented.
- Recommendations persist in its own database with user and tenant scoping, the pending-uniqueness rule, and the documented lifecycle.
- The rule engine is pure, deterministic, tested, and explains every recommendation with evidence.
- Refresh, list, get, apply, and dismiss work, including conflict detection, idempotency, and safe failure handling; applying updates the schedule only through the Activity Service API using the caller's token.
- The `ActivityLogged` consumer tracks staleness idempotently with dead-letter handling and reconnection.
- Gateway routes verified; the real end-to-end flow works (or each blocked part is reported precisely).
- Automated tests are added and executed; the service starts from the built output and from Docker, and `/health` works.
- Documentation is updated; existing services remain intact.

## 14. Final report

Report:

1. Files created/modified, with the `diff` result of each shared file against the Analytics ports and any behavior differences.
2. Verdicts on any pre-existing recommendation-service files.
3. Models, endpoints, and rule definitions implemented (with the actual thresholds).
4. Tenant/user isolation approach and the token-forwarding rule.
5. Apply flow behavior and failure handling, and the staleness/consumer design.
6. Mismatches found between this document and the real Activity or Analytics contracts or event payloads.
7. New dependencies (with versions) and Docker Compose changes.
8. TypeScript notes: the Sequelize typing convention and pitfalls found, and recommendations for migrating the other services.
9. Exact commands executed.
10. Typecheck, build, lint, and test results with passed/failed/skipped counts.
11. Assumptions made.
12. Blockers and remaining work.

Be factual. Never claim a test, typecheck, endpoint, message flow, or integration passed unless you actually ran and verified it.