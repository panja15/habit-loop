# HabitLoop Event-Driven Messaging Catalogue & Conventions

## 1. Overview

HabitLoop uses an asynchronous, event-driven messaging architecture powered by **RabbitMQ** for internal domain events and decoupling microservices.

### Core Principles
- **Single Source of Truth**: The Activity Service is the single authority for activity events (`ActivityLogged`). Downstream consumers (Challenge, Analytics, Recommendation) build their read models, progress counters, and insights from these events.
- **Transactional Outbox**: All state mutations and event publishing are coupled in a single database transaction via the `outbox_events` table before being relayed to RabbitMQ.
- **At-Least-Once Delivery & Idempotency**: All consumers must treat delivery as at-least-once and implement deduplication using `eventId` in a database transaction (`ProcessedEvent` table).
- **Dead-Letter Safety**: Poison pills and malformed payloads are rejected without requeue directly to the Dead-Letter Queue (DLQ).

---

## 2. RabbitMQ Exchange & Topology

| Entity | Name | Type | Durable | Description |
|---|---|---|---|---|
| Primary Exchange | `habitloop.events` | `topic` | Yes | Global domain event bus for HabitLoop services |
| Dead-Letter Exchange | `habitloop.events.dlx` | `topic` | Yes | Dead-letter exchange for unprocessable or exhausted messages |

### Standard Message Attributes & Headers
- `persistent: true` (Delivery mode 2)
- `content-type: application/json`
- Headers:
  - `x-correlation-id`: Distributed trace identifier across services
  - `schemaVersion`: Event schema version (e.g. `"1.0"`)

---

## 3. Event Catalogue

### 1. `ActivityLogged`
Emitted by **Activity Service** whenever a habit completion or miss is recorded (manual or partner).

- **Routing Key**: `activity.logged`
- **Topic Pattern**: `activity.logged` (also matches `activity.logged.#`)
- **Producer**: Activity Service (Outbox Relay)
- **Consumers**:
  - Challenge Service (`challenge-service.activity-logged`)
  - Analytics Service (`analytics-service.activity-logged`)
  - Recommendation Service (`recommendation-service.activity-logged`)

#### Payload Schema (`schemaVersion: "1.0"`)
```json
{
  "eventId": "b3c4d5e6-f7a8-49c0-b1d2-34567890abcd",
  "eventType": "ActivityLogged",
  "schemaVersion": "1.0",
  "tenantId": "11111111-1111-1111-1111-111111111111",
  "userId": "22222222-2222-2222-2222-222222222222",
  "activityId": "33333333-3333-3333-3333-333333333333",
  "logId": "44444444-4444-4444-4444-444444444444",
  "status": "completed",
  "occurredAt": "2026-11-24T06:30:00.000Z",
  "source": "manual"
}
```

---

### 2. `ChallengeJoined`
Emitted by **Challenge Service** whenever a user joins a challenge.

- **Routing Key**: `challenge.joined`
- **Producer**: Challenge Service (Outbox Relay)
- **Consumers**: Analytics Service, Recommendation Service

#### Payload Schema (`schemaVersion: "1.0"`)
```json
{
  "eventId": "c4d5e6f7-a8b9-40c1-b2d3-4567890abcde",
  "eventType": "ChallengeJoined",
  "schemaVersion": "1.0",
  "tenantId": "11111111-1111-1111-1111-111111111111",
  "challengeId": "55555555-5555-5555-5555-555555555555",
  "userId": "22222222-2222-2222-2222-222222222222",
  "activityId": "33333333-3333-3333-3333-333333333333",
  "joinedAt": "2026-11-24T07:00:00.000Z"
}
```

---

### 3. `IntegrationEventReceived`
Emitted by **Integration Service** whenever a valid external webhook is ingested and deduplicated.

- **Routing Key**: `integration.event.received`
- **Producer**: Integration Service (Outbox Relay)
- **Consumers**: Partner Event Processor ("The Lambda" in local adapter mode)

#### Payload Schema (`schemaVersion: "1.0"`)
```json
{
  "eventId": "d5e6f7a8-b9c0-41d2-b3e4-567890abcdef",
  "eventType": "IntegrationEventReceived",
  "schemaVersion": "1.0",
  "tenantId": "11111111-1111-1111-1111-111111111111",
  "integrationId": "66666666-6666-6666-6666-666666666666",
  "provider": "mock",
  "externalEventId": "ext-evt-99",
  "userId": "22222222-2222-2222-2222-222222222222",
  "activityId": "33333333-3333-3333-3333-333333333333",
  "status": "completed",
  "occurredAt": "2026-11-24T06:00:00.000Z",
  "notes": "Imported via mock integration",
  "receivedAt": "2026-11-24T06:05:00.000Z"
}
```

---

## 4. Consumer Rules & Topology

### Queue Naming Convention
- Durable Queue: `<service-name>.<event-type>`
  - Example: `challenge-service.activity-logged`
- Dead-Letter Queue (DLQ): `<service-name>.<event-type>.dlq`
  - Example: `challenge-service.activity-logged.dlq`

### Queue Configuration
```javascript
channel.assertQueue("challenge-service.activity-logged", {
  durable: true,
  deadLetterExchange: "habitloop.events.dlx",
  deadLetterRoutingKey: "challenge-service.activity-logged.dlq",
});
```

### Idempotent Processing Lifecycle
1. **Prefetch**: Set prefetch (e.g. `channel.prefetch(10)`).
2. **Schema Validation**: Validate envelope. Malformed messages are rejected (`channel.reject(msg, false)`) to immediately divert to DLQ.
3. **Database Transaction**:
   - Check and insert `ProcessedEvent(consumer, eventId)`. If `SequelizeUniqueConstraintError`, message was already processed: acknowledge (`channel.ack(msg)`) and exit immediately.
   - Execute domain logic (e.g. increment challenge `progressCount`).
   - Commit transaction.
4. **Acknowledgement**: Call `channel.ack(msg)` **only after** transaction commits.
5. **Transient Failure**: If a database error or timeout occurs, nack with requeue (or route to retry channel) up to `MAX_RETRIES` before dead-lettering.
