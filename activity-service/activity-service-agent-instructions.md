# Agent Instructions — HabitLoop Activity Service

## Objective

Implement the **Activity Service** in the existing HabitLoop repository. Per the case study, this service is responsible for **habit setup and schedule rules**. To support the end-to-end flow ("valid events are stored as activity logs"), it also stores activity logs, including those originating from wearable/partner integrations.

Work within the existing repository conventions. Implement, run, and test the service. Do not stop after generating files.

## 0. How to work (read first)

1. **Plan checkpoint.** After the inspection in Section 1, output a short plan, the exact decisions you will rely on, and a list of assumptions. **Wait for approval before editing any file.**
2. **Git rules.** Work on a new branch (`feature/activity-service`). Commit at the end of each phase. Never push, force-reset, rebase, or delete branches.
3. **Command safety.** Never run destructive database commands (drop, truncate, `sync({ force: true })`, `sync({ alter: true })`) except against the dedicated test database. Never touch the User Service database.
4. **Ambiguity rule.** If the repository does not answer a question, choose the simplest option consistent with this document, document it, and list it under "Assumptions" in the final report.
5. **Phases.** Work in the phases below. Run lint and tests after each phase and fix failures before moving on.
   - Phase 1: Inspection, plan, folder scaffold (copy shared `clients/`, `config/`, `utils/` from `user-service`), models, migrations/table setup.
   - Phase 2: Auth middleware, activity CRUD, schedule endpoints.
   - Phase 3: Logs, deduplication, outbox, publisher.
   - Phase 4: Remaining tests, health/shutdown, documentation, end-to-end run, final report.
6. **Honesty.** Never claim a test, migration, endpoint, or integration passed unless you actually ran and verified it.

## 1. Inspect before editing

1. Inspect the repository structure and the existing `user-service`.
2. Read its `package.json`, Sequelize setup, models, middleware, error handling, logging, environment variables, and tests.
3. Inspect root Docker Compose and API Gateway configuration, if present.
4. Confirm the exact JWT contract used by User Service: signing algorithm, secret/key source, `issuer`, `audience`, expiry, and the exact claim names for user ID, tenant ID, and role. Record them in your plan.
5. Look for any existing event transport/publisher and any existing migrations folder.
6. Record the full `src/` tree of `user-service` (and any other existing service) and compare it with Section 3.
7. Reuse established conventions where appropriate. Do not blindly copy authentication-specific code (User Service routes, controllers, models, and business logic are not to be copied; only the shared `clients/`, `config/`, and `utils/` files are).

Use **ES Modules only** (`import`/`export`), including `.js` extensions on relative imports. Do not use CommonJS.

## 2. Service boundaries and multi-tenancy

- Activity Service owns its own database and tables. Never query or modify User Service tables.
- Use a separate database (for example `habitloop_activities`) if consistent with the repository's per-service database approach. Use PostgreSQL/the same dialect as User Service. (The case study deploys to Amazon RDS, so avoid dialect-specific features that RDS does not support.)
- Every activity, schedule, log, and outbox record is tenant-scoped.
- Verify access tokens using the same JWT contract as User Service. Additionally:
  - Pin the allowed algorithm explicitly (never accept `none` or a token-supplied algorithm).
  - Verify signature, expiry, and `issuer`/`audience` if User Service sets them.
  - Reject tokens that lack a valid `userId` or `tenantId` claim (UUID format).
- Derive `userId`, `tenantId`, and role from the verified token. Never trust body, query, or route tenant IDs for authorization.
- Include the authenticated `tenantId` in **every** read, update, and delete query.
- A user must not access another tenant's data by changing an ID in the URL.
- Do not create cross-database foreign keys. Store the User Service UUID as an application-level identifier.

### Ownership and role rules (decided)

| Role | `GET /activities` | `GET/PATCH/DELETE /activities/:id` and children |
|---|---|---|
| Regular user | Own activities only (`tenantId` + `userId`) | Own activities only |
| Admin (use the exact admin role name from User Service) | All activities in own tenant | All activities in own tenant |

An admin never crosses tenants. A non-owner regular user receives `404` for another user's activity, even in the same tenant.

## 3. Folder structure and shared code (must match other services)

The Activity Service must follow the same layout as `user-service`. Inside the service folder, `src/` is organized like this:

```
activity-service/
├── logs/                          # runtime log files (gitignored, same as user-service)
├── node_modules/
├── src/
│   ├── clients/
│   │   └── consul.client.js       # SAME as other services
│   ├── config/
│   │   ├── db.js                  # SAME as other services
│   │   └── index.js               # SAME as other services
│   ├── controllers/               # request/response handling only
│   ├── middlewares/
│   │   ├── auth.middleware.js     # JWT verification (see Section 2)
│   │   ├── correlationId.middleware.js   # SAME as other services
│   │   └── validate.middleware.js # SAME mechanism as other services
│   ├── models/                    # Sequelize models + associations (index file per repo convention)
│   ├── routes/                    # versioned routers
│   ├── schema/                    # request validation schemas (same library as user-service)
│   ├── services/                  # business logic, outbox, publisher, relay
│   └── utils/
│       ├── appError.js            # SAME as other services
│       ├── logger.js              # SAME as other services
│       └── token.js               # SAME as other services
├── tests/
├── .env.example
├── package.json
└── README.md
```

Verify this against the actual `user-service` tree during inspection (Section 1). If the real tree differs from the diagram above, the real `user-service` tree wins, and you must list the differences in your plan.

### Shared folders: `clients/`, `config/`, `utils/`

These folders must stay **identical in structure, file names, exports, and behavior** to the other services (starting from `user-service`).

- Copy the existing files rather than rewriting them. Keep the same file names, export style, logging format, error class, and config-loading approach.
- Only values that are service-specific may differ, and only through environment variables or config values, for example: service name, port, database name, Consul service registration name/ID, log label. Do not hard-code them in the shared files.
- Do **not** add new files to `clients/`, `config/`, or `utils/`, and do not rename, reorganize, or change the public API of the existing ones. If you believe a change is needed, stop and list it in your plan with the reason; do not make it silently.
- `config/db.js` and `config/index.js`: same Sequelize setup and config pattern; only the database name and credentials come from env.
- `clients/consul.client.js`: same registration/discovery behavior; the service registers under its own name from config. Do not change how User Service registers.
- `utils/appError.js` and `utils/logger.js`: reuse them for all errors and logging. Do not create a second error class or logger.
- `utils/token.js`: keep the same file and the same contract as in other services (algorithm, secret source, claim names). Use only the verification side in Activity Service. Do not change or add token-issuing behavior; for tests, sign test tokens in the test helpers (not in `utils/`).
- Treat these three folders as read-only copies for review purposes: in the final report, state whether each shared file is identical to `user-service` (for example, confirm with `diff`) and list any intentional difference.

### Service-specific code goes elsewhere

Everything new for this service lives in the non-shared folders:

- Validation schemas for activities, schedules, logs, and pagination go in `schema/`, used through `validate.middleware.js`.
- Models (Activity, ActivitySchedule, ActivityLog, OutboxEvent) go in `models/`.
- Business logic, the `EventPublisher` interface, the local publisher adapter, and the outbox relay go in `services/`.
- Routers (including the internal ingestion router) go in `routes/`.
- Do not put business logic in controllers, and do not put service-specific helpers in `utils/`. If you need a helper (for example pagination), place it in `services/` or alongside the module that uses it.
- Follow the same file naming style as `user-service` (for example `*.middleware.js`, `*.client.js`).
- Place tests in `tests/` (or wherever `user-service` keeps its tests; follow that convention).

## 4. Data models

Implement Sequelize models following repository conventions.

### Activity

- `id`: UUID primary key.
- `tenantId`: UUID, required, indexed.
- `userId`: UUID, required; owner, taken from the JWT.
- `name`: required string, trimmed, 1–120 characters.
- `description`: optional text, max 2000 characters.
- `category`: optional string, max 60 characters.
- `status`: enum `active` | `archived`, default `active`.
- Timestamps (`createdAt`, `updatedAt`).
- Index: `(tenantId, userId, status)`.

### ActivitySchedule (exactly one per activity)

- `id`: UUID primary key.
- `tenantId`: UUID, required, indexed.
- `activityId`: UUID, required, FK to Activity (same database), **unique** (one schedule per activity).
- `frequency`: enum `daily` | `weekly` | `custom`.
- `daysOfWeek`: integer array using **ISO weekdays 1–7 (1 = Monday, 7 = Sunday)**, unique values, sorted ascending.
  - `daily`: must be null or omitted (applies every day).
  - `weekly`: required, 1–7 values.
  - `custom`: required, 1–7 values. `custom` means a user-chosen subset of weekdays. (Interval-based or cron-like schedules are out of scope.)
- `timeOfDay`: optional string in 24-hour `HH:mm` format. It is a local wall-clock time in the schedule's `timezone`.
- `timezone`: **IANA timezone name** (for example `Asia/Kolkata`), validated against the runtime's supported zones. Required when `timeOfDay` is set. If omitted when `timeOfDay` is not set, store null. Never assume server-local time.
- `startDate`: required, `YYYY-MM-DD` (DATEONLY).
- `endDate`: optional, `YYYY-MM-DD`, must be on or after `startDate`.
- Timestamps.

### ActivityLog

- `id`: UUID primary key.
- `tenantId`: UUID, required, indexed.
- `activityId`: UUID, required, FK to Activity.
- `userId`: UUID, required; the activity owner the log is recorded for.
- `status`: enum `completed` | `missed`.
- `occurredAt`: required timestamp (UTC, ISO 8601 with offset/`Z`). Must not be more than 5 minutes in the future.
- `source`: enum `manual` | `integration`.
- `externalEventId`: string, max 200 characters. **Required when `source = integration`; must be null when `source = manual`.**
- `notes`: optional text, max 1000 characters.
- Timestamps.
- Indexes:
  - `(tenantId, activityId, occurredAt DESC, id DESC)` for history.
  - **Partial unique index** on `(tenantId, source, externalEventId)` where `source = 'integration'`. Manual logs have a null `externalEventId` and never collide.

### OutboxEvent (required)

- `id`: UUID primary key (also used as the event's `eventId`).
- `tenantId`: UUID, required.
- `eventType`: string (`ActivityLogged`).
- `payload`: JSON.
- `status`: enum `pending` | `published` | `failed`, default `pending`.
- `attempts`: integer, default 0.
- `lastError`: optional short text (no secrets, no tokens).
- `createdAt`, `publishedAt`.
- Index: `(status, createdAt)`.

### Integrity

- Activity has one schedule and many logs. Each child belongs to an Activity.
- Before creating or changing any child record, load the parent Activity using `tenantId` (plus ownership rule) and fail with `404` if it is not found.
- Use migrations if the repository already uses them. Do not introduce destructive schema sync. If local development uses `sequelize.sync()`, follow that convention and document its limitations (no versioned changes, no partial-index guarantees unless defined in the model/raw SQL).

## 5. API

Follow the existing API versioning, response shapes, and error conventions. Base path: `/api/v1`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/activities` | Create activity; optionally create the initial schedule in the same transaction |
| GET | `/api/v1/activities` | List activities (see role rules); paginated; optional `status` filter |
| GET | `/api/v1/activities/:id` | Get activity with its schedule |
| PATCH | `/api/v1/activities/:id` | Update `name`, `description`, `category` |
| DELETE | `/api/v1/activities/:id` | **Soft archive**: set `status = archived`; idempotent; returns `204` |
| PUT | `/api/v1/activities/:id/schedule` | Create or replace the single schedule |
| POST | `/api/v1/activities/:id/logs` | Record a `completed` or `missed` log (manual) |
| GET | `/api/v1/activities/:id/logs` | Paginated history |
| POST | `/internal/v1/activity-logs` | Service-to-service ingestion of integration events (see below) |

### Requirements

- Validate bodies, IDs (UUID), enums, dates, times, timezones, and pagination (`page` >= 1, `limit` 1–100, default 20).
- Reject unknown fields in request bodies. Set a request body size limit (for example 100 KB). Add rate limiting only if the repository already uses it.
- Use consistent error responses and appropriate status codes: `400` validation, `401` missing/invalid token, `403` authenticated but role not allowed, `404` missing or cross-tenant, `409` conflict, `500` unexpected (generic message).
- Return `404` for missing or cross-tenant records. Never disclose that another tenant's record exists.
- Use transactions for multi-record operations (activity + schedule creation; log + outbox row).
- Archived activities: cannot be updated (except they may be read), cannot receive new schedule changes, and cannot receive new logs. Return `409`.
- Use deterministic ordering: activities by `createdAt DESC, id DESC`; logs by `occurredAt DESC, id DESC`. Return pagination metadata (`page`, `limit`, `total`).
- Do not implement challenge, analytics, or recommendation logic here.

### Log creation and deduplication (decided)

- **Public endpoint** `POST /api/v1/activities/:id/logs`: accepts only `source = manual` (set by the server; reject a client-supplied `integration` value with `400`). The `userId` comes from the JWT.
- **Internal endpoint** `POST /internal/v1/activity-logs`: used by the Integration Service / Lambda after it has validated and normalized a partner event.
  - Authenticated with a service credential from environment variables (for example header `x-service-token` compared in constant time with `INTERNAL_SERVICE_TOKEN`), **not** with a user JWT. Make it clear in docs that this is a placeholder for production service-to-service auth (for example IAM-signed calls or a signed service JWT).
  - This is the only place where `tenantId` and `userId` come from the request body, because the caller is a trusted service. Validate that the activity exists and belongs to that `tenantId` and `userId`; otherwise return `404`.
  - Requires `source = integration` and a non-empty `externalEventId`.
  - Do not expose this route through the API Gateway.
- **Duplicate handling:** if a log with the same `(tenantId, source, externalEventId)` already exists, return `200` with the existing log and do **not** create a second log or a second outbox event. A first-time creation returns `201`. Handle the race between two concurrent deliveries by catching the unique-constraint violation and returning the existing row.

## 6. Activity event publishing

After a log is committed, an `ActivityLogged` event must be published to downstream consumers (analytics/dashboard).

**Payload (only these fields):** `eventId`, `eventType` (`ActivityLogged`), `tenantId`, `activityId`, `userId`, `logId`, `status`, `occurredAt`, `source`.

### Required design: transactional outbox

1. In the **same transaction** that inserts the log, insert an `OutboxEvent` row with the payload.
2. A background relay (simple interval poller in the service, started on boot and stopped on graceful shutdown) reads `pending` rows in order, calls the publisher, marks them `published` on success, and increments `attempts` / stores `lastError` on failure. After a configurable maximum number of attempts, mark `failed` and log a warning.
3. If the log insert fails, no outbox row exists.

### Publisher

- First inspect the repository for an existing event transport/publisher and use it. Do not add a new broker or cloud dependency without checking the current architecture.
- If none exists, define a clean `EventPublisher` interface (`publish(event)`) with:
  - a **local development adapter** that writes a structured log line, clearly named (for example `LocalLogPublisher`) and documented as **not production delivery**. Do not claim delivery when the event was only logged locally.
  - Optionally, document where an Amazon EventBridge adapter would plug in (the case study's target architecture). Do not implement or require AWS SDK usage in this task unless the repository already uses it.
- The relay provides at-least-once delivery. Consumers must dedupe using `eventId`. Document this.

## 7. Security and operations

- Protect all `/api/v1/activities*` routes with JWT authentication.
- Enforce tenant isolation in every query and mutation.
- Never log tokens, authorization headers, the internal service token, secrets, or sensitive request bodies.
- Follow the existing Winston structured logging and redaction conventions; integrate with centralized logging if already configured. Preserve correlation/trace IDs if present, and include `tenantId` and `requestId` in log context (never the token).
- Keep credentials in environment variables. Do not commit `.env` or real secrets. Provide `.env.example` with placeholders only.
- Add `GET /health` consistent with other services, including a database connectivity check that does not expose connection strings or secrets.
- Handle database connection failures without crashing on startup silently (fail fast with a clear, non-secret message) and perform graceful shutdown (stop HTTP server, stop outbox relay, close Sequelize connection).
- Error responses for database errors must be generic; no SQL, stack traces, hostnames, or credentials.

## 8. Required tests and execution

Use the repository's existing test framework. Use a dedicated test database and isolated test data; clean up after tests. Never use production/shared data.

Sign test JWTs with the test secret from the test environment, using the same algorithm, issuer, audience, and claim names as User Service.

Add automated tests for:

1. Valid activity creation (with and without an initial schedule).
2. Required fields and invalid input (including unknown fields).
3. Listing is tenant-scoped; a regular user sees only own activities; an admin sees all activities in own tenant only.
4. Cross-tenant get/update/delete returns `404`.
5. A schedule cannot be attached to another tenant's (or another user's) activity.
6. Valid and invalid schedule values: frequency, `daysOfWeek` (range, duplicates, required/forbidden by frequency), `timeOfDay`, timezone, `startDate`/`endDate`.
7. Recording both `completed` and `missed` manual logs.
8. Tenant-scoped, deterministic, paginated history (including pagination bounds).
9. Duplicate integration event delivery is idempotent (same response, one log row, one outbox row), including a concurrent-delivery case.
10. Missing, malformed, expired, wrong-signature, wrong-algorithm, and missing-`tenantId` JWTs are rejected; the internal endpoint rejects a missing/wrong service token; a user JWT cannot create `integration` logs.
11. Safe handling of database errors without leaking secrets.
12. Archived activities reject new logs and edits; `DELETE` is idempotent.
13. An outbox row is created in the same transaction as the log, and is **not** created if the log insert fails.
14. Outbox relay: marks rows `published` on success and retries/marks `failed` on publisher errors.

Actually run and report:

- Lint/format checks, if configured.
- Unit and integration/API tests, with passed/failed/skipped counts and coverage if configured.
- Migrations or table setup against the test and local development databases.
- Service startup and `GET /health`.
- End-to-end API flow using a valid test JWT: create activity, read it, create/update schedule, record a completion, retrieve history; then send the same integration event twice through the internal endpoint and confirm one log.

If a check cannot run because a database, environment variable, Docker service, or other dependency is unavailable, report the exact blocker and command/output. Never mark a check as passed if it was not run.

## 9. Documentation

Update service documentation (README in the service folder) with:

- Responsibility and service boundaries.
- Environment variable names with placeholder examples only.
- Database setup and migration/sync instructions.
- Install/run commands.
- Endpoints with sample request and response bodies (including errors).
- JWT requirements, role rules, and tenant isolation approach.
- Schedule semantics: frequency, ISO weekday numbers, `HH:mm` local time, IANA timezone, date rules.
- Activity log status/source semantics, deduplication rule, and duplicate response behavior.
- Event publishing behavior, outbox design, at-least-once delivery, and limitations (local adapter is not production delivery; internal auth is a placeholder).
- Test commands and actual coverage.
- Assumptions made.

Update root Docker Compose/API Gateway only if needed, preserving existing services and ports. Do not break User Service configuration.

## 10. Out of scope

- Do not modify User Service business logic unless a real compatibility issue requires a minimal, explained change.
- Do not create a separate Auth Service.
- Do not implement Challenge, Integration, Analytics, or Recommendation Service features.
- Do not build frontend UI.
- Do not replace the existing database, logging, tracing, or messaging architecture without justification.
- Do not implement AWS deployment (ECS, ECR, RDS, EventBridge, Lambda, CloudWatch). Do not claim AWS deployment is complete merely because the service runs locally.

## 11. Definition of done

- Activity Service follows project conventions and uses ES Modules.
- Folder structure matches `user-service`; `clients/`, `config/`, and `utils/` are unchanged copies apart from env-driven values.
- Activities, schedules, logs, and outbox rows persist in its own database.
- JWT authentication and tenant isolation are enforced.
- All required endpoints work.
- Log creation supports deduplication and the transactional outbox with the publisher interface.
- Automated tests are added and executed.
- Service starts, shuts down gracefully, and `/health` works.
- Documentation is updated.
- Existing User Service functionality remains intact.

## 12. Final report

At completion, report:

1. Files created/modified, plus the `diff` result for each shared file in `clients/`, `config/`, and `utils/` against `user-service`.
2. Models and endpoints implemented.
3. Tenant-isolation approach and role rules.
4. Event publishing implementation and limitations.
5. Exact commands executed.
6. Test results with passed/failed/skipped counts.
7. Assumptions made.
8. Blockers and remaining work.

Be factual. Never claim a test, migration, endpoint, or integration passed unless you actually ran and verified it.