# HabitLoop Challenge Service

The **Challenge Service** manages community challenges, invites, participation tracking, leaderboards, and event-driven progress calculation for HabitLoop.

## Core Responsibilities
- **Community Challenges**: Create, read, update, and cancel private and public challenges.
- **Challenge Invites**: Send, accept, reject, and revoke invites scoped to the challenge tenant.
- **Participation & Progress**: Join challenges with verified user habits, track completion progress, and leave challenges.
- **Leaderboards**: View deterministic leaderboards strictly isolated to caller's own tenant.
- **Event-Driven Progress**: Consumes `ActivityLogged` events from RabbitMQ topic exchange `habitloop.events` (queue: `challenge-service.activity-logged`) and updates participant progress atomically with idempotent event tracking.
- **Transactional Outbox**: Emits `ChallengeJoined` events via outbox pattern for reliable publish guarantees.

## Multi-Tenancy & Visibility Rules
- **Private Challenges**: Only accessible and discoverable within the owning tenant. Cross-tenant queries return `404 Not Found`.
- **Public Challenges**: Discoverable across all tenants. Cross-tenant reads return a sanitized summary view omitting internal creator/tenant identifiers.
- **Cross-Tenant Participation**: Users from other tenants can participate in public challenges. Their participation is isolated to their own `tenantId`, and the leaderboard is strictly filtered by the caller's tenant.

## API Endpoints

### Challenges (`/api/v1/challenges`)
- `POST /` - Create challenge (`title`, `targetCount`, `startDate`, `endDate`, `visibility: "private"|"public"`, `timezone`).
- `GET /` - List challenges (`?scope=all|tenant|public`).
- `GET /:id` - Get challenge details (full if tenant owner, summary if public cross-tenant, 404 if private cross-tenant).
- `PATCH /:id` - Update challenge (creator or tenant admin only).
- `DELETE /:id` - Soft-delete (cancel) challenge.
- `POST /:id/invites` - Send challenge invite.
- `GET /:id/invites` - List challenge invites.
- `POST /:id/join` - Join challenge with `{ activityId }`.
- `POST /:id/leave` - Leave challenge.
- `GET /:id/progress` - Get caller's challenge progress.
- `GET /:id/participants` - Get participant leaderboard for caller's tenant.

### Challenge Invites (`/api/v1/challenge-invites`)
- `GET /my-invites` - List pending/all invites for authenticated user.
- `POST /:id/accept` - Accept invite.
- `POST /:id/reject` - Reject invite.
- `DELETE /:id` - Revoke invite.

## Running Tests
```bash
npm test
```
All 16 specification tests execute with 100% pass rate.
