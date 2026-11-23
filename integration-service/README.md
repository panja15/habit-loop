# HabitLoop Integration Service

## 1. Overview and Responsibility

The **Integration Service** connects HabitLoop with third-party fitness trackers and external platforms (mock, Strava, Fitbit, Apple Health, Google Fit). It ingests activity events from partners, verifies authenticity using HMAC-SHA256, protects against replay attacks, normalizes disparate formats into canonical events, and idempotently publishes activity records into the HabitLoop ecosystem via an Outbox pipeline and partner event processor.

### Service Boundaries & Multi-Tenancy

- **Port**: `3003` (Internal), proxied at `http://localhost:3000/api/v1/integrations` via API Gateway.
- **Data Isolation**: Strict multi-tenant isolation. All queries and mutations verify tenant identity (`tenantId`) derived exclusively from verified JWT access tokens.
- **Ownership**: The Integration Service owns its database tables in PostgreSQL (`integration_schema`). It never touches User or Activity tables directly.

---

## 2. Architecture & Data Flow

```
External Partner Webhook (HMAC Signed)
       │
       ▼
API Gateway (Port 3000 /api/v1/integrations/webhooks/:provider)
       │ (Streams raw body untouched)
       ▼
Integration Service (Port 3003)
       │
       ├── 1. HMAC Verification (AES-256-GCM decrypted secret) & Replay Window (300s)
       ├── 2. Partner Normalization (Canonical Event)
       ├── 3. Link Resolution (externalAccountId + eventType -> activityId)
       ├── 4. Idempotent Deduplication (tenantId, integrationId, externalEventId)
       │
       ▼ (Atomic DB Transaction)
PostgreSQL Tables:
  - `received_events` (status: received)
  - `outbox_events` (status: pending)
       │
       ▼
Transactional Outbox Relay
       │ (Polls pending events)
       ▼
Local Event Publisher / EventBridge (IntegrationEventReceived)
       │
       ▼
Partner Event Processor ("The Lambda" in `lambda/processPartnerEvent/`)
       │
       ├── 1. State Store Lease / Idempotency Check (ProcessingStateStore)
       ├── 2. Calls Activity Service (POST /internal/v1/activity-logs with x-service-token)
       └── 3. Marks State 'succeeded'
```

---

## 3. Environment Variables

| Variable | Description | Default / Example |
|---|---|---|
| `NODE_ENV` | Environment mode | `development` / `test` / `production` |
| `PORT` | Service port | `3003` |
| `SERVICE_NAME` | Service discovery identifier | `integration-service` |
| `SERVICE_HOST` | Hostname | `localhost` |
| `DB_HOST` | PostgreSQL Host | `localhost` / remote host |
| `DB_PORT` | PostgreSQL Port | `5432` |
| `DB_NAME` | Database Name | `postgres` |
| `DB_SCHEMA` | Schema Name | `integration_schema` (test: `integration_test_schema`) |
| `JWT_ACCESS_SECRET` | HMAC-SHA256 JWT access secret | `<32+ char random string>` |
| `JWT_INTERNAL_SECRET` | Gateway internal secret header | `<32+ char random string>` |
| `INTEGRATION_SECRET_ENCRYPTION_KEY` | AES-256-GCM 32-byte hex key | `<64 hex characters>` |
| `WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS` | Replay tolerance window | `300` |
| `ACTIVITY_SERVICE_URL` | Downstream Activity Service | `http://localhost:3002` |
| `ACTIVITY_INTERNAL_SERVICE_TOKEN` | Service-to-service credential | `dev_internal_service_token_secret` |
| `PROCESSING_STATE_TABLE` | DynamoDB state store table | `integration_event_processing_state` |

---

## 4. Endpoints & API Reference

### User-Facing Endpoints (JWT Required)

All user-facing endpoints require `Authorization: Bearer <token>`.

| Method | Endpoint | Description | Status Codes |
|---|---|---|---|
| `POST` | `/api/v1/integrations` | Register an integration | `201` (returns secret once), `400`, `401` |
| `GET` | `/api/v1/integrations` | List user integrations | `200`, `401` |
| `GET` | `/api/v1/integrations/:id` | Get integration detail + links | `200`, `401`, `404` |
| `PATCH` | `/api/v1/integrations/:id` | Update name / status | `200`, `400`, `401`, `404` |
| `DELETE` | `/api/v1/integrations/:id` | Soft revoke (`status: revoked`) | `200`, `401`, `404` |
| `POST` | `/api/v1/integrations/:id/rotate-secret` | Rotate webhook secret | `200` (returns new secret once), `401`, `404` |
| `POST` | `/api/v1/integrations/:id/links` | Link partner account to habit | `201`, `400`, `401`, `404`, `409`, `503` |
| `GET` | `/api/v1/integrations/:id/links` | List links for integration | `200`, `401`, `404` |
| `DELETE` | `/api/v1/integrations/:id/links/:linkId` | Remove an integration link | `200`, `401`, `404` |
| `GET` | `/api/v1/integrations/:id/events` | Paginated event history | `200`, `401`, `404` |

### Webhook Endpoint (HMAC-SHA256 Authenticated)

`POST /api/v1/integrations/webhooks/:provider`

#### Required Headers
- `x-habitloop-integration-id`: Integration UUID
- `x-habitloop-timestamp`: Current Unix timestamp in seconds
- `x-habitloop-signature`: Hex HMAC-SHA256 computed over `"<timestamp>.<raw body>"` using the decrypted webhook secret

#### Status Codes
- `202 Accepted`: First-time valid event received and queued in Outbox.
- `200 OK`: Duplicate event (`deduplicated: true`). No duplicate outbox or processor run.
- `422 Unprocessable Entity`: No active link matches account and event type (`no_integration_link`).
- `401 Unauthorized`: Invalid signature, expired timestamp (> 300s), missing headers, or inactive integration.

---

## 5. Webhook Signing Helper

Use the built-in helper script to generate headers and test cURL commands:

```bash
node scripts/sign-webhook.js <integrationId> <secret> '<rawJson>'
```

Example:
```bash
node scripts/sign-webhook.js 82db407b-085f-4085-b438-706d422ea822 hl_sec_7856e18f2190f845d3c87e5b61a4032a '{"eventId":"evt-101","externalAccountId":"athlete_99","eventType":"activity.completed","occurredAt":"2026-11-23T08:00:00Z"}'
```

---

## 6. Testing

Run automated tests via Vitest (requires database connectivity):

```bash
npm test
```

### Verified Test Suite (17 Tests Passing)
- **1. Integration Registration & Secret Storage**:
  - `1.1` Registers integration, returns secret once, and stores encrypted at rest.
  - `1.2` `GET /:id` excludes secret and returns links.
  - `1.3` Rejects unauthenticated requests with `401`.
- **2. Secret Rotation**:
  - `2.1` Rotates secret, invalidating old secret and verifying new secret.
- **3. Integration Links & Activity Verification**:
  - `3.1` Creates link after verifying activity in Activity Service.
  - `3.2` Fails `404` when activity does not exist.
  - `3.3` Fails `404` on cross-tenant activity linking.
  - `3.4` Fails `409` on duplicate link.
- **4. Webhook Authentication & Security**:
  - `4.1` Rejects missing headers with `401`.
  - `4.2` Rejects invalid signature with `401`.
  - `4.3` Rejects timestamps beyond replay window (> 300s) with `401`.
  - `4.4` Rejects webhooks for inactive/revoked integrations with `401`.
- **5. Deduplication & Idempotency**:
  - `5.1` Ingests valid webhook and writes `ReceivedEvent` + `OutboxEvent`.
  - `5.2` Deduplicates duplicate event returning `200` without duplicate outbox.
  - `5.3` Rejects unlinked webhook with `422` (`no_integration_link`) without outbox.
- **6. Partner Event Processor ('The Lambda')**:
  - `6.1` Processes event, calls Activity Service internal endpoint, and updates state store.
- **7. End-to-End Pipeline**:
  - `7.1` Full flow: Webhook -> ReceivedEvent -> OutboxEvent -> Relay -> Lambda -> Activity Service.
