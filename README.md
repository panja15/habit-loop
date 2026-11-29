# HabitLoop

HabitLoop is a multi-tenant habit tracking, community challenge, wearable integration, and adaptive schedule recommendation platform built as a **microservices architecture** with a dedicated **API Gateway** and a **SvelteKit 5 + StencilJS** frontend.

## Objectives & Key Features

- **Multi-tenant workspaces**: Users can register, belong to multiple workspaces (tenants), and switch active tenant context via scoped JWTs.
- **Habit & schedule management**: Create habits, configure daily/weekly/custom schedules, and log completions or misses.
- **Community challenges**: Create public or workspace-private challenges, link habits, send/accept invites, and track progress.
- **Wearable & partner integrations**: Register partner webhooks (`mock`, `strava`, `fitbit`, `apple_health`, `google_fit`), manage one-time rotated secrets, and map external events to habits.
- **Event-driven analytics**: Asynchronous `ActivityLogged` processing into user summaries, streaks, daily/weekly UTC trends, and challenge leaderboards.
- **Adaptive recommendations**: Schedule adjustment suggestions with supporting evidence, before/after schedule diffs, refresh, apply, and dismiss workflows.

## Architecture

```mermaid
flowchart LR
    Browser["Browser"] --> Frontend["Frontend BFF (SvelteKit 5 + StencilJS) :4173"]
    Frontend --> Gateway["API Gateway (Express + TS) :3000"]
    Partner["Wearable / Partner"] --> Gateway

    Gateway --> User["User Service :3001"]
    Gateway --> Activity["Activity Service :3002"]
    Gateway --> Integration["Integration Service :3003"]
    Gateway --> Challenge["Challenge Service :3004"]
    Gateway --> Analytics["Analytics Service :3005"]
    Gateway --> Recommendation["Recommendation Service :3006"]

    Activity -->|ActivityLogged| RabbitMQ["RabbitMQ :5672"]
    RabbitMQ --> Analytics
    RabbitMQ --> Challenge
    RabbitMQ --> Recommendation

    Analytics --> DynamoDB["DynamoDB Local :8000 / AWS DynamoDB"]
    Recommendation -->|Read insights| Analytics
    Gateway --> Consul["Consul :8500"]
```

### Service Responsibilities

| Service | Port | Language / Store | Responsibilities |
|---|---|---|---|
| **API Gateway** (`api-gateway`) | `3000` | TypeScript / Express | Single backend entry point, IP rate limiting (`1000 req / 15m`), `X-Correlation-ID` injection, JWT validation (`isAuth`), Consul discovery with static URL fallbacks, proxy routing. |
| **User Service** (`user-service`) | `3001` | Node.js / PostgreSQL | Registration, bcrypt authentication, multi-tenant workspace selection, tenant-scoped JWT issuance, single-use refresh token rotation, logout. |
| **Activity Service** (`activity-service`) | `3002` | Node.js / PostgreSQL | Single source of truth for habits, schedules, and completion/missed logs; transactional outbox publishing `ActivityLogged` to RabbitMQ. |
| **Integration Service** (`integration-service`) | `3003` | Node.js / PostgreSQL | Partner connection CRUD, encrypted webhook secret generation/rotation, HMAC verification, activity link mapping, webhook event ingestion. |
| **Challenge Service** (`challenge-service`) | `3004` | Node.js / PostgreSQL | Public/private challenges, participation linking, invites (`accept`/`reject`), progress updates from `ActivityLogged` events. |
| **Analytics Service** (`analytics-service`) | `3005` | TypeScript / DynamoDB | Idempotent `ActivityLogged` consumer updating user summaries, streaks, daily UTC trends, and challenge leaderboards. |
| **Recommendation Service** (`recommendation-service`) | `3006` | TypeScript / PostgreSQL | Generates schedule timing/frequency suggestions from activity history & analytics; applies accepted schedules via Activity Service. |
| **Frontend** (`frontend/`) | `4173` | SvelteKit 5 + StencilJS (TS) | `adapter-node` BFF (`svelte-app`) managing `httpOnly` session cookies + reusable web components (`stencil-component`). |

> **Local vs. AWS Routing**: Locally, `api-gateway` (`:3000`) handles edge routing, rate limiting, and Consul lookup. In the target AWS architecture, an **Application Load Balancer (ALB)** sits in front of ECS Fargate tasks (`frontend` + `api-gateway`), with **Amazon CloudFront + S3** serving static client assets.

## Technology Stack

- **Frontend**: SvelteKit 5 (`adapter-node`, Svelte 5 runes), StencilJS (`@tushar.panja15/habitloop-component`), Zod, `@fontsource-variable/plus-jakarta-sans`
- **Backend**: Node.js, Express, TypeScript (`api-gateway`, `analytics-service`, `recommendation-service`), JavaScript ESM (`user-service`, `activity-service`, `challenge-service`, `integration-service`)
- **Data & Messaging**: PostgreSQL (Sequelize), DynamoDB, RabbitMQ, HashiCorp Consul
- **Testing & Tooling**: Vitest, Jest (`stencil test`), Playwright, `axe-core`, ESLint, Docker & Docker Compose

## Repository Structure

```text
.
├── api-gateway/              # Express + TypeScript API Gateway (:3000)
├── user-service/             # Auth, tenants, JWT rotation (:3001)
├── activity-service/         # Habits, schedules, logs, outbox (:3002)
├── integration-service/      # Partner webhooks & links (:3003)
├── challenge-service/        # Challenges & invites (:3004)
├── analytics-service/        # TypeScript + DynamoDB analytics (:3005)
├── recommendation-service/   # TypeScript schedule recommendations (:3006)
├── frontend/
│   ├── svelte-app/           # SvelteKit 5 BFF & UI (:4173)
│   ├── stencil-component/    # Reusable StencilJS web components
│   └── docs/                 # API contracts & before/after design captures
├── docs/                     # Architecture, events, deployment, API docs
├── database/                 # Database init directory
├── docker-compose.yml        # Local orchestration
├── ARCHITECTURE.md           # Full system architecture specification
└── LICENSE                   # MIT License
```

## Prerequisites & Installation

- **Node.js** `>= 22` and **npm**
- **Docker** & **Docker Compose** (for running backend services, RabbitMQ, Consul, DynamoDB Local)

Install dependencies for a service or the frontend workspace:

```bash
# Example: frontend workspace
cd frontend
npm install
npm run build --workspace=stencil-component
```

## Environment Configuration

Each service reads its environment configuration from `.env.development` (locally) or container environment variables. Template files (`.env.example`) are provided in each service directory and `frontend/.env.example`.

Copy and customize placeholders before running locally:

```bash
cp api-gateway/.env.example api-gateway/.env.development
cp frontend/.env.example frontend/svelte-app/.env
```

Key frontend variables:
- `API_GATEWAY_URL`: `http://localhost:3000` locally (`http://api-gateway:3000` in Docker Compose)
- `ORIGIN`: `http://127.0.0.1:4173` when running `adapter-node` locally
- `COOKIE_SECURE`: `"false"` for local HTTP, `"true"` behind HTTPS

## Running with Docker Compose

Start all services and infrastructure:

```bash
docker compose up -d --build
```

Stop and remove containers:

```bash
docker compose down
```

### Database Setup & Migrations

- **PostgreSQL services**: Sequelize models initialize schemas per service (`DB_URL`).
- **Analytics Service (DynamoDB Local)**: Run table initialization after DynamoDB Local (`:8000`) is up:

```bash
cd analytics-service
npm run init-db
```

## Frontend Startup (Local Development)

```bash
cd frontend
npm install
npm run build --workspace=stencil-component
npm run dev --workspace=svelte-app
```

Or run the production `adapter-node` build:

```bash
cd frontend
npm run build
ORIGIN=http://127.0.0.1:4173 API_GATEWAY_URL=http://localhost:3000 npm run start
```

Health check: `GET http://127.0.0.1:4173/health`

## Testing

```bash
# Frontend (Stencil specs + Vitest + typecheck + svelte-check + eslint)
cd frontend
npm run typecheck
npm run check
npm run lint
npm run test
npm run test:e2e --workspace=svelte-app   # Requires running server / Playwright browser

# Backend services (example per service)
cd analytics-service && npm test
cd recommendation-service && npm test
cd api-gateway && npm test
```

## End-to-End Walkthrough

1. **Register**: `POST /api/v1/auth/register` (or `/register` in the UI) with email, password, and workspace name.
2. **Create Activity**: `POST /api/v1/activities` (or `/activities/new`) with habit name and optional schedule.
3. **Mark Complete / Missed**: `POST /api/v1/activities/:id/logs` (or **Log completion** / **Mark missed** on `/dashboard` or `/activities/:id`). Activity Service stores the log and publishes `ActivityLogged` to RabbitMQ.
4. **View Analytics**: Visit `/analytics` or `/dashboard` (`GET /api/v1/analytics/users/:userId/summary`, `/streaks`, `/trends`).
5. **Get Recommendations**: Visit `/recommendations` and click **Refresh suggestions** (`POST /api/v1/recommendations/refresh`).
6. **Accept Suggested Timing**: Review the current vs. proposed schedule diff and click **Apply proposed schedule** (`POST /api/v1/recommendations/:id/apply`).

## Documentation Links

- [System Architecture Specification](./ARCHITECTURE.md) & [Architecture Summary](./docs/architecture.md)
- [API Documentation](./docs/api-documentation.md) & [Verified API Contracts](./frontend/docs/api-contracts.md)
- [Domain Events Catalog](./docs/events.md)
- [TypeScript Conventions](./docs/typescript-conventions.md)
- [AWS Deployment Guide](./docs/deployment.md)
- [Frontend README](./frontend/README.md) & [Stencil Component README](./frontend/stencil-component/README.md)

## AWS Architecture Overview

The repository includes container `Dockerfile`s for each service and a multi-stage `frontend/Dockerfile` designed for **Amazon ECR + Amazon ECS (Fargate)** behind an **ALB**, with **Amazon CloudFront + S3** for static assets, **Amazon RDS (PostgreSQL)**, **Amazon DynamoDB**, **Amazon MQ (RabbitMQ)**, **EventBridge + Lambda**, and **CloudWatch**. AWS provisioning has not been deployed or tested from this repository; see [docs/deployment.md](./docs/deployment.md).

## Screenshots

Visual before/after captures across `390px`, `768px`, and `1280px` (light & dark) are available under [`frontend/docs/design/before/`](./frontend/docs/design/before/) and [`frontend/docs/design/after/`](./frontend/docs/design/after/).
