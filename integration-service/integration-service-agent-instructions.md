# Agent Instructions — HabitLoop Integration Service

## Objective

Implement the **Integration Service** in the existing HabitLoop repository. Per the architecture, it is responsible for **external wearable and partner integration management and event ingestion**:

- Register and manage integrations and the **integration links** that map a partner account/device to a HabitLoop `tenantId`, `userId`, and `activityId`.
- Receive partner events through an authenticated webhook, validate and normalize them, store them, and publish `IntegrationEventReceived` through a transactional outbox.
- Include the **partner-event processor** (the "Lambda" step) as a self-contained handler that validates/enriches the event and stores it as an activity log through the Activity Service's internal endpoint. Locally, a clearly marked adapter simulates EventBridge and Lambda.

Work within the existing repository conventions. Implement, run, and test the service. Do not stop after generating files.

Source of truth: `ARCHITECTURE.md` (Sections 4.4, 6, 7, 8, 12, 14). If this file and the architecture conflict, the architecture wins and you must report the conflict.

## 0. How to work (read first)

1. **Audit first.** Existing integration-service files (if any) may be AI-generated and wrong or invented. Treat them as untrusted until verified against the real `user-service`, `activity-service`, `api-gateway`, `docker-compose`, and this document.
2. **Plan checkpoint.** After the inspection in Section 1, output a short plan, verdicts for any existing integration-service files (KEEP / FIX / REPLACE / DELETE with evidence), the decisions you will rely on, any new dependency you want to add, and assumptions. **Wait for approval before editing any file.**
3. **Git rules.** Work on a branch `feature/integration-service`. Commit at the end of each phase. Never push, force-reset, or rebase. Do not delete files without listing them and getting approval.
4. **Command safety.** Never run destructive database commands (drop, truncate, `sync({ force: true })`, `sync({ alter: true })`) except against the dedicated test database. Never touch other services' databases.
5. **Ambiguity rule.** If the repo gives no answer, choose the simplest option consistent with this document, document it, and list it under "Assumptions" in the final report.
6. **Phases** (run lint and tests after each):
   - Phase 1: Inspection, plan, folder scaffold (shared folders copied from `user-service`), models, migrations/table setup.
   - Phase 2: Auth middleware, integration CRUD, secret handling, integration links.
   - Phase 3: Webhook (HMAC auth, dedupe, normalization), received events, outbox, publisher interface and relay.
   - Phase 4: Partner-event processor handler, local adapter, processing-state store, remaining tests, gateway route update, Docker Compose, docs, end-to-end run, final report.
7. **Honesty.** Never claim a test, migration, endpoint, or integration passed unless you actually ran and verified it.

## 1. Inspect before editing

1. Inspect the repository structure and compare `user-service`, `activity-service`, and `api-gateway`.
2. Read `user-service` and `activity-service`: `package.json`, Sequelize setup, models, middlewares (especially the JWT auth middleware), error handling, logging, environment variables, outbox/publisher/relay implementation (reuse its pattern), and tests.
3. Read the **real** Activity Service internal endpoint: route, header used for the service credential, request body fields, validation rules, and the status codes for created (`201`), duplicate (`200`), not found, and validation errors. Your processor must match what is actually implemented. Report mismatches with this document.
4. Read the gateway `routeTable.js` and note the integration routes currently defined.
5. Inspect root Docker Compose: ports, networks, Consul, databases, and whether DynamoDB Local exists.
6. Confirm the exact JWT contract used by User Service (algorithm, secret/key source, `iss`, `aud`, claim names `sub`, `tenantId`, `role`, exact role names).
7. Record the test framework and lint setup.

Use **ES Modules only** (`import`/`export`), with `.js` extensions on relative imports. No CommonJS.

## 2. Service boundaries and multi-tenancy

- Integration Service owns its own database (for example `habitloop_integrations`) and tables. Never query or modify other services' tables.
- Do not create cross-database foreign keys. `userId`, `activityId`, and `tenantId` are application-level UUIDs.
- User-facing routes (`/api/v1/integrations*`, except webhooks) require JWT authentication. Derive `userId` (`sub`), `tenantId`, and `role` only from the verified token. Never trust body, query, or route tenant IDs.
- Include the authenticated `tenantId` in every read, update, and delete query. Return `404` for missing or cross-tenant records.
- Role rules (use the exact role names from User Service):

| Role | List/read | Create/update/revoke |
|---|---|---|
| Regular user | Own integrations (`tenantId` + `userId`) | Own integrations |
| Admin | All integrations in own tenant | All integrations in own tenant |

- **Webhook exception (the only one):** the webhook has no user JWT. The integration is looked up by the integration ID in the request, the HMAC signature is verified with that integration's secret, and `tenantId`/`userId` are taken from the **stored integration and link records**, never from the payload. Reject everything else.
- Do not implement Challenge, Analytics, or Recommendation features. Do not implement real third-party OAuth flows.

## 3. Folder structure and shared code (must match other services)

Use the same layout as `user-service`:

```
integration-service/
├── logs/
├── src/
│   ├── clients/        └── consul.client.js     # SAME as other services
│   ├── config/         ├── db.js                # SAME as other services
│   │                   └── index.js             # SAME as other services
│   ├── controllers/
│   ├── middlewares/    ├── auth.middleware.js           # JWT verification (same contract as user-service)
│   │                   ├── correlationId.middleware.js  # SAME as other services
│   │                   ├── validate.middleware.js       # SAME mechanism as other services
│   │                   └── webhookAuth.middleware.js    # HMAC verification (new)
│   ├── models/
│   ├── routes/
│   ├── schema/
│   ├── services/
│   └── utils/          ├── appError.js          # SAME as other services
│                       ├── logger.js            # SAME as other services
│                       └── token.js             # SAME as other services
├── lambda/
│   └── processPartnerEvent/   # self-contained processor handler (see Section 7)
├── tests/
├── .env.example
├── Dockerfile
├── package.json
└── README.md
```

Rules:

- Verify the layout against the real `user-service`. If it differs, the real tree wins; list differences in your plan.
- `clients/`, `config/`, and `utils/` must stay **identical in structure, file names, exports, and behavior** to the other services. Copy the existing files; only env-driven values (service name, port, database name) may differ. Do not add, rename, or restructure files there.
- Service-specific code goes elsewhere: models in `models/`, schemas in `schema/`, business logic, providers, crypto helper, outbox/relay, publishers, and the Activity Service API helper in `services/`, routers in `routes/`.
- Do not put service-specific helpers in `utils/` or an Activity Service HTTP client in `clients/`.
- In the final report, `diff` each shared file against `user-service` and state whether it is identical.

## 4. Data models

Follow repository conventions (Sequelize). All tenant-owned tables include `tenantId` (UUID, required, indexed).

### Integration

- `id` UUID PK; `tenantId`; `userId` (owner, from JWT).
- `provider`: string, validated against the provider registry (see Section 6). Implement a `mock` provider; design the registry so more can be added.
- `name`: required string, 1–120 characters.
- `status`: enum `active` | `disabled` | `revoked`, default `active`.
- `webhookSecretEncrypted`: the HMAC secret, **encrypted at rest** (AES-256-GCM, key from `INTEGRATION_SECRET_ENCRYPTION_KEY`). Never returned after creation, never logged.
- `secretLastRotatedAt`, timestamps.
- Index `(tenantId, userId, status)`.

### IntegrationLink

- `id` UUID PK; `tenantId`; `integrationId` FK; `userId`; `activityId` (UUID, application-level reference to Activity Service).
- `externalAccountId`: string, the partner's account/device identifier.
- `eventType`: string, the partner event type this link handles (for example `workout_completed`).
- `status`: `active` | `disabled`.
- Unique `(integrationId, externalAccountId, eventType)`. Index `(tenantId, integrationId)`.

### ReceivedEvent

- `id` UUID PK (this is the `eventId` published downstream); `tenantId`; `integrationId`; `provider`.
- `externalEventId`: string, required (partner's stable event ID).
- `rawPayload`: JSON, size-limited (for example 64 KB). Treat as sensitive (health/fitness data).
- `normalizedPayload`: JSON (canonical form, Section 6).
- `status`: enum `received` | `published` | `publish_failed` | `rejected`.
- `failureReason`: short text, no secrets.
- `receivedAt`, `publishedAt`.
- **Unique `(tenantId, integrationId, externalEventId)`** for webhook deduplication.
- Index `(tenantId, integrationId, receivedAt DESC, id DESC)`.

### OutboxEvent

Same design as the Activity Service outbox (follow its implementation): `id` (= `eventId`), `tenantId`, `eventType` (`IntegrationEventReceived`), `payload` JSON, `status` `pending` | `published` | `failed`, `attempts`, `lastError`, `createdAt`, `publishedAt`, index `(status, createdAt)`.

### Integrity

- An Integration has many links and received events. Verify the parent (with `tenantId` and ownership rule) before creating or changing children.
- Use migrations if the repository uses them. No destructive schema sync. If local development uses `sequelize.sync()`, follow that convention and document its limits (including how the partial/unique indexes are created).

## 5. API

Base path `/api/v1`. Follow existing versioning, response shapes, and error conventions.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/integrations` | JWT | Create an integration. Returns the webhook secret **once** in the response |
| GET | `/integrations` | JWT | List integrations (role rules); paginated; optional `status` filter |
| GET | `/integrations/:id` | JWT | Get an integration (no secret) |
| PATCH | `/integrations/:id` | JWT | Update `name` and `status` (`active`/`disabled`) |
| DELETE | `/integrations/:id` | JWT | Soft revoke (`status = revoked`); idempotent; `204` |
| POST | `/integrations/:id/rotate-secret` | JWT | Generate a new secret, returned once |
| POST | `/integrations/:id/links` | JWT | Create a link to an activity |
| GET | `/integrations/:id/links` | JWT | List links |
| DELETE | `/integrations/:id/links/:linkId` | JWT | Remove a link |
| GET | `/integrations/:id/events` | JWT | Paginated received events (no raw payload in the list) |
| POST | `/integrations/webhooks/:provider` | HMAC | Partner event ingestion (Section 6) |

Requirements:

- Validate bodies, IDs (UUID), enums, and pagination (`page` >= 1, `limit` 1–100, default 20). Reject unknown fields. Deterministic ordering (`createdAt DESC, id DESC`; events by `receivedAt DESC, id DESC`).
- Status codes: `400` validation, `401` unauthenticated, `403` role not allowed, `404` missing/cross-tenant, `409` conflict, `500` generic.
- Revoked or disabled integrations cannot be changed (except reading), cannot receive webhooks, and cannot get new links (`409`).
- **Link creation validates the activity:** call the Activity Service REST API (`GET /api/v1/activities/:id`) with the caller's own `Authorization` header, resolving the service through the existing discovery pattern or env URL. If it returns `404`, respond `404`/`400`; if the Activity Service is unreachable, respond `503` without leaking internals. Keep this call in `services/` (not `clients/`).
- The create-integration response includes the secret exactly once; subsequent reads never include it.

## 6. Webhook ingestion

`POST /api/v1/integrations/webhooks/:provider` (the gateway forwards the raw body untouched).

### Authentication (HMAC)

Required headers (names are decisions; document them):

- `x-habitloop-integration-id`: the integration UUID.
- `x-habitloop-timestamp`: Unix seconds.
- `x-habitloop-signature`: hex HMAC-SHA256 over `"<timestamp>.<raw body>"` using the integration's secret.

Rules:

1. Read the **raw body** for the webhook route (for example `express.raw`) and verify the HMAC **before** parsing JSON. Other routes keep normal JSON parsing.
2. Look up the integration by ID only (no tenant filter; this is the one exception). It must be `active` and its `provider` must match `:provider`. Otherwise return `401` with a generic message (do not reveal whether the integration exists).
3. Decrypt the secret, compute the HMAC, and compare with `crypto.timingSafeEqual`.
4. Reject timestamps outside a tolerance (default 5 minutes, env-configurable) to limit replay.
5. Unauthenticated requests must not create database rows. Log only a safe summary (no signature, no secret, no payload).

### Validation and normalization

- A provider module (in `services/providers/`) validates the partner-specific payload and converts it to the **canonical form**:

```json
{
  "externalEventId": "string",
  "externalAccountId": "string",
  "eventType": "string",
  "status": "completed | missed",
  "occurredAt": "ISO 8601 UTC",
  "notes": "optional string"
}
```

- Implement the `mock` provider with a simple documented payload format. Do not invent real vendor APIs.
- Limit body size (for example 64 KB). Reject malformed JSON and unknown required-field problems with `400`.
- Resolve the **integration link** by `(integrationId, externalAccountId, eventType)` and require it to be `active`. Take `tenantId`, `userId`, and `activityId` from the integration/link records.
- If no link matches, record the event as `rejected` with reason `no_integration_link` and return `422`. If the payload is invalid after authentication, record a `rejected` event (store only a size-limited payload) and return `400`.

### Deduplication and storage (decided)

- In **one transaction**: insert the `ReceivedEvent` (status `received`) and an `OutboxEvent` (`pending`).
- Duplicate delivery (same `(tenantId, integrationId, externalEventId)`): do **not** create another event or outbox row; return `200` with the existing event reference. First-time acceptance returns `202`. Handle concurrent duplicates by catching the unique-constraint violation and returning the existing record.
- Never log raw payloads, signatures, secrets, or tokens.

## 7. Event publishing and the partner-event processor

### Published event

`IntegrationEventReceived`, with only necessary fields: `eventId` (the received event ID / outbox ID), `eventType`, `schemaVersion`, `tenantId`, `integrationId`, `provider`, `externalEventId`, `userId`, `activityId`, `status`, `occurredAt`, `notes` (if any), `receivedAt`. Keep it small (EventBridge has a size limit); do not include the raw payload.

### Outbox, relay, publisher

- Follow the Activity Service's outbox, relay, and `EventPublisher` pattern (same behavior: poll `pending` rows, publish, mark `published`, increment `attempts`/`lastError` on failure, mark `failed` after the maximum attempts, stop cleanly on shutdown). Update `ReceivedEvent.status` to `published` or `publish_failed` accordingly.
- Delivery is **at-least-once**. Document it.
- Define the `EventPublisher` interface and provide a **local adapter** (for example `LocalProcessorPublisher`) that invokes the processor handler below with retry and backoff. It is clearly named and documented as a **local simulation of EventBridge + Lambda, not production delivery**. Do not claim delivery to AWS. An `EventBridgePublisher` may be documented as future work; do not implement AWS SDK EventBridge calls in this task.

### Processor handler (the "Lambda")

Create `lambda/processPartnerEvent/handler.js`, a **self-contained ES module** that can later be zipped and deployed (no imports from `src/`). It receives the event detail and does:

1. **Validate** the canonical event again (required fields, UUIDs, enums, timestamps).
2. **Enrich/normalize**: convert `occurredAt` to UTC ISO format, reject timestamps beyond the allowed future skew, set `source` to `integration`, and build the Activity log request.
3. **Store as an activity log:** call the Activity Service internal endpoint (path, credential header, and body exactly as implemented in the Activity Service; URL and credential from environment variables) with `tenantId`, `userId`, `activityId`, `status`, `occurredAt`, `source: "integration"`, `externalEventId`, `notes`.
4. Interpret the response: `201` created and `200` duplicate are both **success** (idempotent). `5xx`, timeouts, and network errors are **transient** (throw so the caller retries). `400`/`404`/`409` are **permanent** failures (do not retry).
5. Record the outcome in a **processing-state store** (interface `ProcessingStateStore`), keyed by tenant and `eventId`, with `status` (`processing` | `succeeded` | `failed`), `attempts`, `lastError` (no secrets), `updatedAt`.

The state store belongs to the pipeline, not to the Integration Service's PostgreSQL database and not to the Analytics tables. Implementation:

- Use an `ProcessingStateStore` interface with a DynamoDB adapter (table name from env, keys such as `PK = TENANT#<tenantId>`, `SK = EVENT#<eventId>`) pointing at **DynamoDB Local** in development, and an in-memory adapter for unit tests.
- This requires the AWS SDK v3 DynamoDB client. **List it as a new dependency in your plan and wait for approval.** If DynamoDB Local is not in Docker Compose, you may add it (Analytics will need it as well) and must report the change.
- Permanently failed events are recorded as `failed` in the state store and logged as a dead-letter simulation. Do not claim SQS/DLQ deployment.

The Activity Service's own deduplication is the idempotency guarantee: retries and duplicate deliveries must never create a second log.

## 8. Security and operations

- Protect all `/api/v1/integrations*` routes except the webhook with JWT authentication (same contract as User Service; pinned algorithm; verify `iss`/`aud` if used; reject tokens missing valid `sub`/`tenantId`).
- The webhook is protected by HMAC only. The service must not accept any caller-supplied tenant or user identifiers from the webhook payload for authorization.
- Encrypt secrets at rest. Never return, log, or put secrets, signatures, tokens, the Activity Service credential, or raw payloads in logs or errors. Follow existing Winston redaction conventions.
- Request body limits, including a small limit on webhook bodies.
- Preserve correlation IDs and include them in logs and outgoing calls.
- `GET /health` consistent with other services, including a database check without exposing secrets.
- Graceful shutdown: stop HTTP server, stop the outbox relay, close Sequelize and any other connections.
- Database errors return generic responses (no SQL, hostnames, or credentials).
- Credentials come from environment variables; no committed `.env`. Provide `.env.example` with placeholders: `INTEGRATION_SECRET_ENCRYPTION_KEY`, `WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS`, `ACTIVITY_SERVICE_URL`, `ACTIVITY_INTERNAL_SERVICE_TOKEN`, `PROCESSING_STATE_TABLE`, `DYNAMODB_ENDPOINT`, outbox settings, plus the usual service/database/JWT variables.
- Do not log the personal fitness data in payloads. Document the data sensitivity and that retention/cleanup of `rawPayload` is not implemented.

## 9. Required tests and execution

Use the repository's existing test framework, a dedicated test database, and isolated data; clean up afterwards. Sign test JWTs with the test secret and the real claim names. Mock the Activity Service with a small HTTP server in tests.

Add automated tests for:

1. Create integration (secret returned once, never on read/list), validation errors, unknown fields rejected.
2. Secret is stored encrypted (database value differs from the plaintext) and is never in logs.
3. Listing is tenant-scoped; regular user sees only own integrations; admin sees all in own tenant only.
4. Cross-tenant and cross-user get/update/revoke return `404`.
5. Link creation: valid link, activity not found (mock Activity returns `404`), Activity Service unreachable (`503`), duplicate link (`409`), link on another tenant's integration denied.
6. Revoked/disabled integration rejects new links and webhooks; revoke is idempotent.
7. Missing, malformed, expired, wrong-signature, wrong-algorithm, and missing-`tenantId` JWTs rejected.
8. Webhook HMAC: valid signature accepted; wrong signature, wrong secret, missing headers, tampered body, and expired/future timestamp all return `401` and create **no** database rows; unknown integration ID returns the same generic `401`.
9. Webhook payload validation: invalid payload recorded as `rejected` (`400`); unmapped account returns `422` and is recorded as `rejected`.
10. Webhook uses stored `tenantId`/`userId`/`activityId`; identifiers inside the payload cannot override them.
11. Duplicate webhook delivery is idempotent: second call returns `200`, one received event, one outbox row; includes a concurrent-delivery case.
12. Received event and outbox row are created in one transaction; neither exists if the insert fails.
13. Outbox relay: marks `published` on success, retries and marks `failed` after the maximum attempts, updates `ReceivedEvent.status`.
14. Processor handler (with the Activity Service mocked): `201` and `200` both succeed; `5xx`/timeout is retried then recorded as `failed`; `400`/`404` fail without retry; the request body sent to the Activity Service matches its real contract; the state store records outcomes.
15. End-to-end local flow with the real Activity Service (if available): create integration, link, send a signed webhook twice, confirm exactly one activity log exists and the processing state shows `succeeded`.
16. Safe handling of database errors without leaking secrets; health endpoint; graceful shutdown.

Actually run and report:

- Lint/format checks, if configured.
- Unit and integration/API tests, with passed/failed/skipped counts and coverage if configured.
- Migrations or table setup against the test and development databases.
- Service startup and `GET /health`.
- The real flow through the API Gateway with Docker Compose: login, create an activity, create an integration (note the secret), create a link, send a signed webhook (show the signing command or script used), confirm the activity log appears in the Activity Service history, and send the same webhook again to confirm no duplicate.

If a check cannot run because a dependency is unavailable, report the exact blocker and command/output. Never mark it passed if it was not run.

## 10. Gateway, Docker Compose, and documentation

- **Gateway route update (minimal, allowed):** add the missing integration routes to the gateway's `routeTable.js` (`/api/v1/integrations/:id`, `/:id/links`, `/:id/links/:linkId`, `/:id/rotate-secret`, `/:id/events`) with the correct methods and `jwt` auth, keep the webhook route as `partner`, and keep `/internal/*` blocked. Run the gateway tests afterwards. Make no other gateway changes.
- Add the service (and its database, and DynamoDB Local if needed) to root Docker Compose, preserving existing services, ports, and networks. Do not break User, Activity, or Gateway configuration.
- Update the service README: responsibility and boundaries; environment variables (placeholders only); database setup and migration/sync instructions; install/run commands; endpoints with sample requests and responses (including the signed-webhook example and a helper script to sign test payloads); HMAC scheme and replay window; secret handling and rotation; the canonical event and provider module guide; outbox/publisher behavior and the local simulation limitation; processor handler contract and retry rules; the processing-state store; test commands and actual results; assumptions.

## 11. Out of scope

- Challenge, Analytics, and Recommendation features. No RabbitMQ publishing from this service.
- Real wearable vendor integrations or OAuth flows.
- Real AWS EventBridge, Lambda, SQS, or DynamoDB deployment. Do not claim AWS deployment is complete because the local simulation works.
- Frontend UI.
- Changing User Service or Activity Service behavior. If the Activity Service's internal contract does not match this document, adapt the processor to the real contract and report the difference; do not modify Activity Service unless a real compatibility problem requires a minimal, explained change.
- Replacing the existing database, logging, tracing, or messaging architecture.

## 12. Definition of done

- Integration Service follows project conventions and uses ES Modules; `clients/`, `config/`, `utils/` match the other services apart from env-driven values.
- Integrations, links, received events, and outbox rows persist in its own database; secrets are encrypted.
- JWT authentication, role rules, and tenant isolation are enforced; the webhook is protected by HMAC with replay protection.
- Webhook deduplication, transactional outbox, relay, and the publisher interface work.
- The processor handler turns a published event into exactly one activity log through the Activity Service, with correct retry/permanent-failure behavior and recorded processing state.
- Gateway routes updated and verified; real end-to-end flow works through the gateway.
- Automated tests are added and executed; service starts and `/health` works.
- Documentation is updated; existing services remain intact.

## 13. Final report

Report:

1. Files created/modified, plus the `diff` result for each shared file against `user-service`.
2. Verdicts on any pre-existing integration-service files.
3. Models, endpoints, and the webhook scheme implemented.
4. Tenant-isolation approach, role rules, and the documented webhook exception.
5. Event publishing, processor, and processing-state implementation, and their limitations (local simulation, at-least-once, no real AWS).
6. Mismatches found between this document and the real Activity Service contract.
7. New dependencies added and Docker Compose changes.
8. Exact commands executed.
9. Test results with passed/failed/skipped counts.
10. Assumptions made.
11. Blockers and remaining work.

Be factual. Never claim a test, migration, endpoint, or integration passed unless you actually ran and verified it.