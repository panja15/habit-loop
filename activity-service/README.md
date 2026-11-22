# HabitLoop — Activity Service

## 1. Service Purpose
The **Activity Service** is a core microservice in the HabitLoop multi-tenant platform responsible for:
- Managing user habits/activities (creation, retrieval, updates, soft archiving).
- Configuring habit schedules (frequency: `daily`, `weekly`, `custom`, days of week, start/end dates, reminder times).
- Recording completed and missed activity logs.
- Tracking activity history with date filtering and pagination.
- Strictly enforcing application-level multi-tenancy and data isolation per tenant and user.
- Exposing a `/health` endpoint for database and service readiness checks.

---

## 2. Technology Stack
- **Runtime:** Node.js (v20+)
- **Framework:** Express.js (v5)
- **Module System:** JavaScript ES Modules (`"type": "module"`)
- **ORM:** Sequelize (v6)
- **Database:** PostgreSQL (`habitloop_activities` / Supabase schema isolation)
- **Validation:** Zod schemas
- **Authentication:** JWT (JSON Web Tokens)
- **Logging:** Winston structured logger with automatic secret redaction
- **Service Discovery:** HashiCorp Consul
- **Testing:** Vitest & Supertest

---

## 3. Directory Structure
Following the architecture of `user-service`:

```text
activity-service/
├── src/
│   ├── clients/
│   │   └── consul.client.js
│   ├── config/
│   │   ├── database.js
│   │   └── index.js
│   ├── controllers/
│   │   ├── habit.controller.js
│   │   ├── habit-schedule.controller.js
│   │   └── activity-log.controller.js
│   ├── middlewares/
│   │   ├── auth.middleware.js
│   │   ├── correlationId.middleware.js
│   │   └── validate.middleware.js
│   ├── models/
│   │   ├── index.js
│   │   ├── habit.model.js
│   │   ├── habit-schedule.model.js
│   │   └── activity-log.model.js
│   ├── routes/
│   │   ├── habit.routes.js
│   │   └── activity-log.routes.js
│   ├── schema/
│   │   ├── habit.schema.js
│   │   ├── habit-schedule.schema.js
│   │   └── activity-log.schema.js
│   ├── services/
│   │   ├── habit.service.js
│   │   ├── habit-schedule.service.js
│   │   └── activity-log.service.js
│   ├── utils/
│   │   ├── appError.js
│   │   └── logger.js
│   └── app.js
├── test/
│   ├── habit-service.test.js
│   └── setup.js
├── .env.example
├── .env.development
├── package.json
└── README.md
```

---

## 4. Environment Variables
Copy `.env.example` to `.env.development`:

```env
PORT=3002
NODE_ENV=development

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
DB_NAME=habitloop_activities
DB_USER=postgres
DB_PASSWORD=your_db_password
DB_SCHEMA=activity_schema

JWT_ACCESS_SECRET=replace_with_long_random_secret
JWT_INTERNAL_SECRET=replace_with_another_long_random_secret

RABBITMQ_URL=amqp://localhost:5672
EXCHANGE_NAME=activity.exchange
```

---

## 5. Database Models & Relationships

### Habits (`habits`)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | UUID | Primary Key | Auto-generated UUIDv4 |
| `tenantId` | UUID | NOT NULL, Indexed | Tenant workspace identifier |
| `userId` | UUID | NOT NULL, Indexed | Creator / owner user identifier |
| `name` | STRING | NOT NULL | Habit name |
| `description`| TEXT | Nullable | Habit description |
| `status` | ENUM | active, archived | Default: `active` |
| `createdAt` | DATE | Automatic | Timestamp |
| `updatedAt` | DATE | Automatic | Timestamp |

### Habit Schedules (`habit_schedules`)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | UUID | Primary Key | Auto-generated UUIDv4 |
| `habitId` | UUID | NOT NULL, Indexed | References `habits(id)` |
| `frequency` | ENUM | daily, weekly, custom | Frequency rule |
| `daysOfWeek` | JSONB | Nullable | Array of days `[0..6]` (0=Sun, 6=Sat) |
| `startDate` | DATEONLY | NOT NULL | YYYY-MM-DD |
| `endDate` | DATEONLY | Nullable | YYYY-MM-DD |
| `reminderTime`| TIME | Nullable | HH:mm or HH:mm:ss |
| `createdAt` | DATE | Automatic | Timestamp |
| `updatedAt` | DATE | Automatic | Timestamp |

### Activity Logs (`activity_logs`)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | UUID | Primary Key | Auto-generated UUIDv4 |
| `tenantId` | UUID | NOT NULL, Indexed | Tenant workspace identifier |
| `habitId` | UUID | NOT NULL, Indexed | References `habits(id)` |
| `userId` | UUID | NOT NULL, Indexed | User identifier |
| `activityDate`| DATEONLY | NOT NULL | YYYY-MM-DD |
| `status` | ENUM | completed, missed | Log status |
| `completedAt` | DATE | Nullable | Timestamp if completed, null if missed |
| `source` | ENUM | manual, wearable | Default: `manual` |
| `createdAt` | DATE | Automatic | Timestamp |
| `updatedAt` | DATE | Automatic | Timestamp |

### Unique Constraints
- `(tenantId, habitId, activityDate)`: Unique constraint ensures duplicate logs cannot be submitted for the same habit on the same day.

---

## 6. API Endpoints

### Habit Management
- `POST /api/v1/activities`: Create habit.
- `GET /api/v1/activities`: List authenticated user's habits (supports pagination & status filter).
- `GET /api/v1/activities/:id`: Retrieve habit with schedules and recent logs.
- `PUT /api/v1/activities/:id`: Update habit details.
- `DELETE /api/v1/activities/:id`: Soft archive habit (`status: "archived"`).

### Schedule Management
- `POST /api/v1/activities/:id/schedules`: Create schedule for habit.
- `GET /api/v1/activities/:id/schedules`: List schedules for habit.
- `PUT /api/v1/activities/:id/schedules/:scheduleId`: Update specific schedule.
- `DELETE /api/v1/activities/:id/schedules/:scheduleId`: Delete specific schedule.

### Activity Logs
- `POST /api/v1/activities/:id/logs`: Record completed or missed activity log.
- `GET /api/v1/activities/:id/logs`: Retrieve activity log history (supports `startDate`, `endDate`, `status`, `source`, `page`, `limit`).

### Health Check
- `GET /health`: Returns service and database connectivity status.

---

## 7. Multi-Tenancy & Security
1. **JWT Verification:** Authenticates Bearer tokens using `JWT_ACCESS_SECRET`.
2. **Context Derivation:** Strictly derives `userId` (from `sub`) and `tenantId` (from `tenantId`) from the verified token. Request body `tenantId` or `userId` parameters are completely ignored.
3. **Query Scoping:** Every single query incorporates `{ tenantId, userId }`.
4. **Information Leakage Prevention:** Querying or updating another user's or another tenant's record yields `404 Not Found` with `NOT_FOUND`.

---

## 8. Local Setup & Run Commands

```bash
# 1. Install dependencies
npm install

# 2. Run in development mode
npm run dev

# 3. Run production mode
npm start

# 4. Run automated test suite
npm test
```

---

## 9. Git Bash-Compatible cURL Examples

Replace `$TOKEN` with your valid JWT access token and `$GATEWAY_URL` with `http://localhost:3000` (or `http://localhost:3002` if calling directly).

### 1. Create Habit
```bash
curl -X POST http://localhost:3000/api/v1/activities \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Daily Meditation",
    "description": "15 minutes mindfulness breathing"
  }'
```

### 2. List Habits
```bash
curl -X GET "http://localhost:3000/api/v1/activities?page=1&limit=20&status=active" \
  -H "Authorization: Bearer $TOKEN"
```

### 3. Get Habit by ID
```bash
curl -X GET http://localhost:3000/api/v1/activities/00000000-0000-0000-0000-000000000001 \
  -H "Authorization: Bearer $TOKEN"
```

### 4. Update Habit
```bash
curl -X PUT http://localhost:3000/api/v1/activities/00000000-0000-0000-0000-000000000001 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Mindful Meditation & Yoga",
    "description": "20 minutes mindfulness meditation and yoga"
  }'
```

### 5. Archive Habit
```bash
curl -X DELETE http://localhost:3000/api/v1/activities/00000000-0000-0000-0000-000000000001 \
  -H "Authorization: Bearer $TOKEN"
```

### 6. Create Schedule
```bash
curl -X POST http://localhost:3000/api/v1/activities/00000000-0000-0000-0000-000000000001/schedules \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "frequency": "weekly",
    "daysOfWeek": [1, 3, 5],
    "startDate": "2026-12-01",
    "endDate": "2027-12-01",
    "reminderTime": "07:30"
  }'
```

### 7. Update Schedule
```bash
curl -X PUT http://localhost:3000/api/v1/activities/00000000-0000-0000-0000-000000000001/schedules/00000000-0000-0000-0000-000000000002 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "reminderTime": "08:00"
  }'
```

### 8. Record Completed Activity
```bash
curl -X POST http://localhost:3000/api/v1/activities/00000000-0000-0000-0000-000000000001/logs \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "completed",
    "activityDate": "2026-11-22",
    "source": "manual"
  }'
```

### 9. Record Missed Activity
```bash
curl -X POST http://localhost:3000/api/v1/activities/00000000-0000-0000-0000-000000000001/logs \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "missed",
    "activityDate": "2026-11-23"
  }'
```

### 10. Retrieve Activity History
```bash
curl -X GET "http://localhost:3000/api/v1/activities/00000000-0000-0000-0000-000000000001/logs?startDate=2026-11-01&endDate=2026-11-30&page=1&limit=20" \
  -H "Authorization: Bearer $TOKEN"
```

### 11. Attempt Unauthorized Access (No Token)
```bash
curl -X GET http://localhost:3000/api/v1/activities
# Expected: 401 Unauthorized
```

### 12. Attempt Cross-Tenant Access
```bash
# Using a token issued for Tenant B to read Tenant A's record ID:
curl -X GET http://localhost:3000/api/v1/activities/00000000-0000-0000-0000-000000000001 \
  -H "Authorization: Bearer $TENANT_B_TOKEN"
# Expected: 404 Not Found (Record does not exist within Tenant B)
```
