# HabitLoop Activity Service

The **Activity Service** is the single source of truth for activities, schedules, and activity logs (both manual and wearable/partner integrations) in the HabitLoop platform.

---

## 1. Responsibilities & Boundaries

- **Activities (Habits)**: Manage activity lifecycle (`active`, `archived`), names, categories, and descriptions.
- **Schedules**: Enforce exactly one schedule per activity (daily, weekly, or custom weekdays) with 24-hour wall-clock times and IANA timezones.
- **Activity Logs**: Authoritative record of completed or missed activities. Supports manual user logs and service-to-service integration event logs.
- **Deduplication**: Idempotent processing of external integration events via `(tenantId, source, externalEventId)`.
- **Transactional Outbox & Event Publishing**: Writes `ActivityLogged` domain events to an outbox table in the same transaction as the log entry, dispatched asynchronously via an outbox relay to RabbitMQ or a local development logger adapter.
- **Multi-Tenant Security**: Strict tenant isolation across all endpoints. Regular `member` users only see their own activities; `admin` users can see all activities in their own tenant. Cross-tenant access always returns `404 Not Found`.

---

## 2. Environment Variables

Create a `.env.development` or `.env` file based on the following template (placeholders only):

```env
NODE_ENV=development
PORT=3002

SERVICE_NAME=activity-service
SERVICE_HOST=localhost
SERVICE_HEALTH_URL=

LOG_LEVEL=info
LOG_FILE_PATH=logs/app.log

DISCOVERY_SERVICE_HOST=localhost
DISCOVERY_SERVICE_PORT=8500
HEALTH_CHECK_INTERVAL=10s

DB_HOST=localhost
DB_PORT=5432
DB_NAME=postgres
DB_USER=postgres.lciaptvihbvtekefgrxn
DB_PASSWORD=your_db_password
DB_SCHEMA=activity_schema

JWT_ACCESS_SECRET=your_jwt_access_secret_min_32_characters
JWT_INTERNAL_SECRET=your_jwt_internal_secret_min_32_characters

# Internal Service-to-Service Credential (used for /internal/v1/* ingestion)
INTERNAL_SERVICE_TOKEN=your_internal_service_token_secret

# Message Broker Configuration
RABBITMQ_URL=amqp://localhost:5672
EXCHANGE_NAME=activity.exchange
```

---

## 3. Database & Table Setup

The service uses PostgreSQL with Sequelize ORM. Tables are tenant-isolated and stored within the schema defined by `DB_SCHEMA` (`activity_schema`):

- `activities`: Core activity entities (`id`, `tenant_id`, `user_id`, `name`, `description`, `category`, `status`).
- `activity_schedules`: Exactly one schedule per activity (`activity_id` is unique).
- `activity_logs`: Historical completion/missed records with partial unique index on `(tenant_id, source, external_event_id)` where `source = 'integration'`.
- `outbox_events`: Transactional outbox table (`status: pending|published|failed`, `payload`, `attempts`, `last_error`).

### Table Synchronization
In development, tables are automatically initialized and synchronized on startup via `syncDB()` without destroying existing production data:
```bash
npm run dev
```

---

## 4. Install & Run Commands

```bash
# Install dependencies
npm install

# Run in development mode (with nodemon and .env.development)
npm run dev

# Run in production mode
npm start

# Run automated tests
npm test
```

---

## 5. API Endpoints

### 5.1 Habit / Activity Management

#### Create Activity
`POST /api/v1/activities` (JWT required)
```json
// Request Body
{
  "name": "Morning Running",
  "description": "5km run around the park",
  "category": "Fitness",
  "schedule": {
    "frequency": "weekly",
    "daysOfWeek": [1, 3, 5],
    "timeOfDay": "06:30",
    "timezone": "America/New_York",
    "startDate": "2026-12-01"
  }
}

// Response (201 Created)
{
  "success": true,
  "message": "Activity created successfully",
  "data": {
    "id": "729a0bf4-cb49-4a4b-b566-24d144dcfb0d",
    "tenantId": "ff4600c6-f590-44c2-b385-b2ce8f14d440",
    "userId": "5626d7a4-74d1-4e41-83b0-b8748cbb986e",
    "name": "Morning Running",
    "description": "5km run around the park",
    "category": "Fitness",
    "status": "active",
    "schedule": {
      "frequency": "weekly",
      "daysOfWeek": [1, 3, 5],
      "timeOfDay": "06:30",
      "timezone": "America/New_York",
      "startDate": "2026-12-01"
    }
  }
}
```

#### List Activities
`GET /api/v1/activities?page=1&limit=20&status=active` (JWT required)
```json
// Response (200 OK)
{
  "success": true,
  "data": [ ... ],
  "pagination": {
    "total": 1,
    "page": 1,
    "limit": 20,
    "totalPages": 1
  }
}
```

#### Get Activity by ID
`GET /api/v1/activities/:id` (JWT required)

#### Update Activity
`PATCH /api/v1/activities/:id` (JWT required)
```json
// Request Body
{
  "name": "Morning Jogging",
  "category": "Cardio"
}
```

#### Archive Activity (Soft Delete)
`DELETE /api/v1/activities/:id` (JWT required)
- Returns `204 No Content`
- Idempotent: sets `status = 'archived'`

---

### 5.2 Schedule Configuration

#### Configure Single Schedule
`PUT /api/v1/activities/:id/schedule` (JWT required)
- Replaces or creates the single schedule attached to the activity.
```json
// Request Body
{
  "frequency": "custom",
  "daysOfWeek": [2, 4, 6],
  "timeOfDay": "18:00",
  "timezone": "Europe/London",
  "startDate": "2026-12-01",
  "endDate": "2027-12-31"
}
```

---

### 5.3 Activity Logs

#### Record Manual Activity Log
`POST /api/v1/activities/:id/logs` (JWT required)
```json
// Request Body
{
  "status": "completed",
  "occurredAt": "2026-11-23T06:30:00.000Z",
  "notes": "Great morning run"
}
```

#### Retrieve Activity History
`GET /api/v1/activities/:id/logs?page=1&limit=20&status=completed` (JWT required)

---

### 5.4 Internal Ingestion (Service-to-Service)

#### Ingest Integration Event
`POST /internal/v1/activity-logs`
- Header: `x-service-token: <INTERNAL_SERVICE_TOKEN>`
- Never exposed through public API Gateway.
- Idempotent: replaying the same `externalEventId` returns `200 OK` with the existing log and generates **no duplicate outbox event**.
```json
// Request Body
{
  "tenantId": "ff4600c6-f590-44c2-b385-b2ce8f14d440",
  "userId": "5626d7a4-74d1-4e41-83b0-b8748cbb986e",
  "activityId": "729a0bf4-cb49-4a4b-b566-24d144dcfb0d",
  "status": "completed",
  "occurredAt": "2026-11-23T06:30:00.000Z",
  "source": "integration",
  "externalEventId": "garmin-fit-sync-987654",
  "notes": "Imported from Garmin Connect"
}
```

---

## 6. Schedule Semantics

- **Frequencies**: `daily`, `weekly`, `custom`.
- **ISO Weekdays (`daysOfWeek`)**: `1 = Monday, 2 = Tuesday, ..., 7 = Sunday`.
  - For `daily`: must be null or omitted.
  - For `weekly` and `custom`: required array of unique integers within `1..7`.
- **Time of Day (`timeOfDay`)**: 24-hour wall-clock format `HH:mm`.
- **Timezone (`timezone`)**: Valid IANA timezone name (e.g. `America/New_York`, `Asia/Kolkata`). Required whenever `timeOfDay` is set.
- **Date Constraints**: `startDate` is required (YYYY-MM-DD); `endDate` must be on or after `startDate`.

---

## 7. Event Publishing & Outbox Relay

When an activity log is saved (manual or integration), an `OutboxEvent` row is inserted inside the same database transaction with payload:
```json
{
  "eventId": "uuid-v4",
  "eventType": "ActivityLogged",
  "tenantId": "uuid",
  "activityId": "uuid",
  "userId": "uuid",
  "logId": "uuid",
  "status": "completed",
  "occurredAt": "2026-11-23T06:30:00.000Z",
  "source": "manual"
}
```

- **Outbox Relay**: A background interval poller (`outboxRelay`) checks for `pending` rows, invokes `eventPublisher.publish()`, and marks rows `published`. If publishing fails repeatedly, it marks them `failed` after 5 attempts.
- **Broker Adapter**: Publishes to RabbitMQ topic exchange (`activity.exchange`) when connected, and falls back to `LocalLogPublisher` (structured logger) in local development mode without a running message broker.

---

## 8. Test Execution & Coverage

Run the test suite:
```bash
npm test
```
All 14 automated specification tests cover:
1. Valid activity creation (with & without initial schedule)
2. Input validation & strict rejection of unexpected fields
3. Tenant isolation & role rules (regular user vs tenant admin)
4. Cross-tenant 404 responses
5. Schedule isolation across tenants and non-owning users
6. Frequency, weekday (1..7), time, timezone, and date range validation
7. Completed and missed manual log recording
8. Deterministic paginated history
9. Idempotent integration event deduplication
10. JWT security: missing, malformed, expired, wrong-algorithm, tenantless tokens, and unauthorized service token
11. Secret redaction in logger without circular reference errors
12. Archived activities rejecting mutations & idempotent delete (204)
13. Outbox transaction atomicity
14. Outbox relay event publishing and state transitions
