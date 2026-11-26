# HabitLoop Recommendation Service (TypeScript)

Personalized, explainable activity frequency and timing recommendations for HabitLoop.

## Responsibilities & Boundaries

- **Owns**: PostgreSQL database (`recommendation_service`, schema `recommendation_schema`) storing `recommendations`, `recommendation_states`, and `processed_events`.
- **Consumes**: `ActivityLogged` domain events from RabbitMQ (`habitloop.events` -> `recommendation-service.activity-logged`) strictly for tracking recommendation **staleness**.
- **Reads via REST**: Activity setup/schedules from `activity-service` and timing/trends insights from `analytics-service` using the caller's JWT `Authorization` header (passed through transiently during HTTP requests only; never persisted or logged).
- **Mutates Schedules Only via Activity Service API**: Applying a recommendation validates that the current schedule has not drifted from `scheduleSnapshot` and issues `PUT /api/v1/activities/:id/schedule` as the authenticated user.
- **Multi-Tenant & User Privacy**: All queries scope by both `tenantId` and `userId` from the verified JWT (`req.auth`). Even admins see only their own recommendations; cross-user and cross-tenant lookups return `404`.

## TypeScript Setup & Scripts

Configured with strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `NodeNext` ESM with `.js` relative import specifiers), separate `tsconfig.build.json` (`dist/`), ESLint (`no-explicit-any`, `no-non-null-assertion`), and Vitest.

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm run build       # tsc -p tsconfig.build.json -> dist/
npm start           # node dist/server.js
npm run dev         # tsx watch src/server.ts
npm test            # vitest run
```

## Environment Variables

Copy `.env.example` to `.env.development` (or `.env.test` for tests) and provide real values:

- **Service & Discovery**: `NODE_ENV`, `PORT` (`3006`), `SERVICE_NAME`, `SERVICE_HOST`, `SERVICE_HEALTH_URL`, `DISCOVERY_SERVICE_HOST`, `DISCOVERY_SERVICE_PORT`, `HEALTH_CHECK_INTERVAL`
- **PostgreSQL**: `DB_URL` or (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SCHEMA`, `DB_SSL`)
- **RabbitMQ**: `RABBITMQ_URL`, `RABBITMQ_EXCHANGE` (`habitloop.events`), `RABBITMQ_DLX_EXCHANGE` (`habitloop.events.dlx`), `RABBITMQ_QUEUE` (`recommendation-service.activity-logged`), `RABBITMQ_DLQ` (`recommendation-service.activity-logged.dlq`), `RABBITMQ_PREFETCH` (`10`), `RABBITMQ_MAX_RETRIES` (`3`)
- **Upstreams & Auth**: `ACTIVITY_SERVICE_URL`, `ANALYTICS_SERVICE_URL`, `UPSTREAM_TIMEOUT_MS` (`5000`), `UPSTREAM_CONCURRENCY` (`5`), `MAX_ACTIVITIES` (`50`), `JWT_ACCESS_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`
- **Lifecycle & Rule Thresholds**: `REFRESH_COOLDOWN_SECONDS` (`60`), `RECOMMENDATION_TTL_DAYS` (`14`), `REGEN_TTL_HOURS` (`24`), `STALE_EVENT_THRESHOLD` (`5`), `APPLY_LOCK_SECONDS` (`30`), `MIN_COMPLETIONS` (`10`), `TIMING_MIN_SHARE` (`0.30`), `TIMING_MIN_DIFF_HOURS` (`2`), `LOW_RATE` (`0.50`), `REDUCED_DAYS` (`4`), `MIN_RECENT_LOGS` (`14`)

## Database Setup

Uses Sequelize (`syncDB()` creates schema `recommendation_schema` if configured, synchronizes models, and executes `CREATE UNIQUE INDEX IF NOT EXISTS recommendations_pending_unique_idx ON ... (tenant_id, user_id, activity_id, type) WHERE status = 'pending'`). No destructive sync (`force` / `alter`) is run in development or production.

## REST Endpoints (`/api/v1/recommendations`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/recommendations?status=pending&activityId=&page=1&limit=20` | Lists caller's recommendations (`generatedAt DESC, id DESC`), `meta.stale`, `meta.lastGeneratedAt` |
| `GET` | `/api/v1/recommendations/:id` | Gets a single recommendation (`404` if missing or owned by another user/tenant) |
| `POST` | `/api/v1/recommendations/refresh` | Optional `{ "activityId": "uuid" }`; computes recommendations (returns `200` + `meta.cooldown: true` within cooldown) |
| `POST` | `/api/v1/recommendations/:id/apply` | Atomically claims `applying`, verifies no drift against `scheduleSnapshot`, calls `PUT /activities/:id/schedule`, marks `applied` |
| `POST` | `/api/v1/recommendations/:id/dismiss` | Transitions `pending` -> `dismissed` (idempotent; identical `contentHash` suppressed on subsequent refresh) |
| `GET` | `/health` | Returns `200 UP` or `503 DEGRADED` with `{ database, rabbitmq }` status |

## Rule Engine & Data Limitations

Pure deterministic functions in `src/services/rules/`:
1. **`timing_shift`**: Peak UTC hour (tie: earliest hour) with `share >= 0.30`, converted via `Intl.DateTimeFormat` at generation time (current DST offset), proposed when no `timeOfDay` exists or circular hour distance `>= 2`.
2. **`frequency_reduce`**: On `daily` schedules when last-30-day logs `>= 14` and completion rate `< 0.50`, proposes `frequency: "custom"` on top 4 ISO weekdays (ties: lower weekday first, sorted ascending).
3. **`days_adjust`**: On `weekly`/`custom` schedules, swaps the weakest scheduled day (`< 50%` of scheduled-day average) for the strongest unscheduled weekday.

**Limitations**: Analytics are UTC-based; hour/weekday breakdowns are all-time while `frequency_reduce` rate uses the last 30 UTC days. DST conversions reflect the offset at recommendation generation time.

## Apply Flow, Staleness & RabbitMQ Topology

- **Apply Safety**: Uses atomic `UPDATE ... WHERE (status = 'pending' AND expires_at > now) OR (status = 'applying' AND applying_at < cutoff) RETURNING *`. Stale `scheduleSnapshot` -> `409 RECOMMENDATION_OUTDATED` (`superseded`); Activity `400` -> `422`; Activity `5xx`/timeout -> `503` and reverts lock to `pending`.
- **Staleness Consumer**: Consumes `activity.logged` from `habitloop.events` into durable queue `recommendation-service.activity-logged` (DLX `habitloop.events.dlx` -> DLQ `recommendation-service.activity-logged.dlq`). Invalidates/drops malformed messages immediately without requeue, inserts `processed_events(consumer, event_id)` and atomically increments `recommendation_states.events_since_generation` in one transaction, retries transient DB failures up to 3 times before dead-lettering, and reconnects with backoff.
- **Note**: Background consumers never compute recommendations because caller JWTs are never stored.
