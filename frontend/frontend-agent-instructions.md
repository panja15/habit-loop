# Agent Instructions — HabitLoop Frontend (SvelteKit 5 + StencilJS)

## Objective

Build the **HabitLoop frontend** in the existing repository, in **TypeScript**, using **SvelteKit with Svelte 5 runes** and reusable **StencilJS web components**. It must work against the real backend through the API Gateway.

The case study (Session 2) requires:

- SvelteKit routes for **onboarding, dashboard, challenge feed, integrations, and recommendations**.
- Reusable Stencil (or Lit) components for **activity summaries, challenge cards, partner connection tiles, and chart widgets**.
- **Form actions** for creating activities, accepting challenge invites, and linking external integrations.
- **Dynamic dashboard updates** after each activity log or external device event.
- A **recommendations page** that makes timing suggestions visible and actionable.
- **Rune-based application state management**.

Work within the existing repository conventions. Implement, run, and test the frontend against the running stack. Do not stop after generating files.

Source of truth for backend behavior: the **real code and responses** of the services and the gateway (not documents). Use `ARCHITECTURE.md` (Sections 3, 9, 10, 12) and `docs/events.md` for context. If a document and the running backend disagree, the backend wins and you must report the difference.

## 0. How to work (read first)

1. **Audit first.** Existing frontend files (if any) may be AI-generated and wrong or invented. Treat them as untrusted until verified.
2. **Contract inventory before any UI.** Read the real code of the gateway and each service, then call the real endpoints through the gateway with Docker Compose. Record, for every endpoint the frontend uses: method, path, auth mode, request body, response shape, pagination shape, error codes and shapes. Put this in `frontend/docs/api-contracts.md`. Anything the UI needs that no endpoint provides is a **gap**: report it, never invent an endpoint, and do not change backend services.
3. **Plan checkpoint.** After the audit and inventory, output a short plan, verdicts for any existing frontend files (KEEP / FIX / REPLACE / DELETE with evidence), the decisions you will rely on, every new dependency (with versions), and assumptions. **Wait for approval before editing any file.**
4. **Git rules.** Work on a branch `feature/frontend`. Commit at the end of each phase. Never push, force-reset, or rebase. Do not delete files without listing them and getting approval.
5. **Command safety.** Use only test accounts and test data. Never run destructive commands against shared or production-like data. Never commit `.env` or real secrets.
6. **Ambiguity rule.** If the repo gives no answer, choose the simplest option consistent with this document, document it, and list it under "Assumptions" in the final report.
7. **Phases** (run typecheck, `svelte-check`, lint, and tests after each):
   - Phase 1: Audit, contract inventory, scaffold, tooling, design tokens, Stencil component library with tests.
   - Phase 2: Server foundation (hooks, session, API client), onboarding and auth routes.
   - Phase 3: Activities, dashboard, live updates.
   - Phase 4: Challenges and integrations.
   - Phase 5: Recommendations, analytics page, accessibility and error polish, Docker/Compose, documentation, end-to-end tests, final report.
8. **Honesty.** Never claim a test, build, page, or flow passed unless you actually ran and verified it.

## 1. Inspect before editing

1. Inspect the repository: backend services, gateway (`routeTable`, auth modes, CORS, rate limits), root Docker Compose (ports, networks, service names), and any existing `frontend` folder.
2. Read the **real** User Service auth flow: register, login, `select-tenant`, refresh, logout; token response shapes; the claims inside the access token (`sub`, `tenantId`, `role`, `exp`); whether the pre-tenant token differs; refresh-token rotation and reuse behavior; exact role names.
3. Read the real Activity, Challenge, Integration, Analytics, and Recommendation APIs as exposed **through the gateway**, including error shapes and status codes (`400`, `401`, `403`, `404`, `409`, `422`, `429`, `503`).
4. Check the gateway: which routes exist, CORS settings, rate limits, and whether the frontend can reach it from the SvelteKit server container.
5. Check Node version and package manager used in the repo.
6. Start the stack and run a real login through the gateway; record the output.

## 2. Architecture decisions (decided; list them in your plan)

### 2.1 Server-side rendering with a backend-for-frontend (BFF) pattern

- Use **SvelteKit with `adapter-node`** (a Node server). Form actions need a server runtime, so a purely static build cannot satisfy the "form actions" requirement.
- The **browser never calls the gateway directly**. Browser → SvelteKit server (load functions, form actions, internal `+server.ts` endpoints) → API Gateway. The gateway URL is a **server-only** environment variable (`$env/dynamic/private`) and must never reach client code.
- Access and refresh tokens are stored in **httpOnly cookies** (`Secure` outside local development, `SameSite=Lax`, `Path=/`), never in `localStorage`, `sessionStorage`, URLs, page HTML, or client-side JavaScript.

### 2.2 Hosting (AWS) and the static assets decision

The case study hosts the frontend on **Amazon S3 with CloudFront**. A SvelteKit server cannot run on S3. The decided approach:

- Build static assets (`build/client`, including immutable hashed assets) so they can be published to **S3 and served by CloudFront** (set `kit.paths.assets` from a build-time variable).
- Run the SvelteKit Node server (form actions, BFF endpoints) as a **container** that CloudFront/ALB route dynamic requests to (the ECS pattern already used for the services).
- Do **not** perform AWS deployment in this task. Document the commands and the CloudFront origin/behavior layout in the README, and **state clearly that this is a deliberate deviation from "frontend entirely on S3"** with the reason (form actions). The alternative, a pure static SPA, would lose form actions. Put both options in your plan and wait for approval of this decision.

### 2.3 Rune-based state management

- Application state uses **Svelte 5 runes only** (`$state`, `$derived`, `$effect`, `$props`), in `*.svelte.ts` modules. Do not use Svelte stores (`writable`/`readable`) for application state.
- **Critical (SSR safety):** module-level `$state` on the server is shared by all requests and would leak data between users. Create state **instances per request** (classes or factory functions) and provide them through Svelte context from the root layout. Never keep user data in module-level state. Add a test that proves two simultaneous requests do not share state.
- State areas: session (user, active tenant, role, derived flags), dashboard (summary, streaks, trend, recent activity, sync status), toasts/notifications, and UI state (filters, dialogs). Server data arrives through `load`; client state handles UI and live updates.

### 2.4 Stencil components

- A separate Stencil package builds web components (Section 4). Consume them in SvelteKit as custom elements, registered **client-side only** (guard with `browser`), with typed JSX/Svelte element declarations generated from Stencil's `components.d.ts`.
- Components receive complex data as **properties** (not attributes) and communicate through **typed CustomEvents**.
- Custom elements do not render during SSR: reserve their layout space with CSS (for example `:not(:defined)` placeholders with a minimum size) and give meaningful fallback content so pages remain usable before hydration.

### 2.5 Live dashboard updates (no backend push channel exists)

The backend has no WebSocket or SSE endpoint, and the data pipeline is eventually consistent (event flows through RabbitMQ before Analytics reflects it). Use **polling through the BFF**:

- An internal endpoint (for example `/api/dashboard`) returns the data the dashboard needs, built from gateway calls using the session cookie.
- A rune-based sync controller polls it (default every 15 seconds while the tab is visible, paused when hidden, exponential backoff on errors, stop on `401`), with one in-flight request at a time, and only updates state when the data actually changed.
- After the user records a log, apply an **optimistic update**, then poll quickly (for example every 1.5 seconds, up to about 10 attempts) until the Analytics numbers reflect it, and show a "syncing" indicator in the meantime. Never show stale numbers as final.
- For external device events: the dashboard polls and shows activity logs with their `source` (for example a "from device" badge) and the latest integration events; it must handle the delay between the webhook, the Lambda-style processing, and the activity log appearing.
- Show a visible sync status (`live`, `syncing`, `retrying`, `offline`) with `aria-live` announcements.

## 3. Pages and flows

All pages: responsive (mobile-first), accessible (Section 8), with loading, empty, and error states. Protected pages redirect to `/login?redirectTo=...` when there is no session, and to `/select-tenant` when no tenant is active.

| Route | Purpose |
|---|---|
| `/register`, `/login`, `/select-tenant`, `/logout` | Onboarding and session. Register → login → select tenant → first-activity step |
| `/onboarding` | Guided first run: create the first activity (with schedule), optionally connect a device |
| `/dashboard` | Summary cards (completed, missed, completion rate), streaks, 30-day trend chart, today's activities with quick log buttons, challenge progress, recent activity feed with source badges, sync status |
| `/activities`, `/activities/new`, `/activities/[id]` | List, create, detail with schedule editing, history (paginated), archive |
| `/challenges` | **Challenge feed** with tabs (tenant, public, mine), challenge cards, pending invites banner |
| `/challenges/new`, `/challenges/[id]` | Create (public only for admins), details, join with an activity, progress, leaderboard (own tenant), invites management for owners/admins |
| `/challenges/invites` | My invites: accept / reject |
| `/integrations`, `/integrations/[id]` | Partner tiles, create integration (secret shown **once**), links (map device account to activity), received events, rotate secret, revoke |
| `/recommendations` | Recommendations list with evidence, stale indicator, refresh, **apply** (with before/after schedule view and confirmation), dismiss |
| `/analytics` | Trends (day/week), timing by hour and weekday (UTC, labeled as such), streaks; tenant-wide summary for admins only |

### Form actions (required)

Implement as SvelteKit form actions with **progressive enhancement** (`use:enhance`), server-side validation, and field-level error display. They must also work with JavaScript disabled:

- **Create activity** (optionally with an initial schedule).
- **Accept (and reject) a challenge invite.**
- **Link an external integration**: create an integration, and create an integration link to an activity.
- Also as form actions: login, register, select tenant, logout, update schedule, record a log (completed/missed), archive activity, create/join/leave challenge, send/revoke invite, rotate/revoke integration, apply/dismiss/refresh recommendations.

Rules:

- Validate input on the server (same rules as the backend: lengths, UUIDs, dates, `HH:mm`, IANA timezone, ISO weekdays 1–7). Client-side hints are optional and never replace server validation.
- Map backend errors to user-friendly messages: `400/422` to field errors, `401` to re-login (after one refresh attempt), `403` to a permission message, `404` to a not-found page, `409` to a conflict message (for example `RECOMMENDATION_OUTDATED` triggers a "refresh recommendations" prompt), `429` to a "try again in N seconds" message using `Retry-After`, `503`/network to a retry message. Never show raw backend errors, stack traces, or internal URLs.
- The integration **secret is returned only in the action's response**, displayed once with a copy button and a clear warning, and never stored in state beyond that view, URLs, logs, or storage.
- Dates and times display in the browser's timezone, except schedules, which display in the schedule's own timezone with the zone shown. Analytics values are UTC and must be labeled "UTC".

## 4. Stencil component library

Location: `frontend/components` (a Stencil project, TypeScript, shadow DOM, CSS custom properties for theming so SvelteKit tokens flow into components). Build to the custom-elements output and consume from the app package (use npm workspaces or a local file dependency; document the choice).

| Component | Properties | Events |
|---|---|---|
| `hl-activity-summary` | `name`, `category`, `status`, `scheduleText`, `streak`, `completedCount`, `missedCount`, `lastLoggedAt`, `loading` | `hlLog` (`{ status: 'completed' \| 'missed' }`), `hlOpen` |
| `hl-challenge-card` | `title`, `description`, `visibility`, `phase`, `startDate`, `endDate`, `targetCount`, `participantCount`, `progress` (optional), `joined` | `hlJoin`, `hlOpen` |
| `hl-partner-tile` | `provider`, `name`, `status`, `linkedCount`, `lastEventAt`, `lastEventStatus` | `hlManage` |
| `hl-chart-widget` | `type` (`line` \| `bar`), `title`, `labels`, `series`, `unit`, `emptyText` | `hlPointSelect` |

Requirements:

- Typed props and event details; keyboard operable; visible focus; no color-only meaning; `prefers-reduced-motion` respected.
- `hl-chart-widget` is **pure SVG** (no charting dependency unless approved), responsive, with `role="img"`, a summary `aria-label`, and a visually hidden data table fallback; handles empty and loading states.
- No network calls or backend knowledge inside components: they only render properties and emit events.
- Stencil spec tests for each component (render, property updates, empty/loading states, event emission, accessibility attributes). A development-only gallery route (not included in production builds) shows all components and states.

## 5. Server foundation

- **`hooks.server.ts`**: read the session cookies; decode (not verify) the access token only for expiry and display claims; the backend remains the authority. If the access token is expired or near expiry and a refresh token exists, refresh it using a **single-flight** guard per refresh token (refresh-token rotation makes concurrent refreshes dangerous: a second use of a rotated token may revoke the session), set the new cookies, and continue. On refresh failure, clear cookies and redirect to login. Populate `event.locals` with the typed session. Generate or forward a correlation ID. Add security headers.
- **Typed API client** in `src/lib/server/api/` (never imported by client code): one module per backend domain; builds requests to `GATEWAY_URL`, adds the `Authorization` header from the cookie and the correlation ID, applies timeouts, maps responses to typed results or typed errors, and **validates every response at runtime** (so contract drift fails loudly in one place). Use the repo's validation approach or the library approved in your plan.
- Route guards in `+layout.server.ts` or hooks; role-based UI is only a convenience (the backend enforces authorization).
- **Security:** enable SvelteKit's CSRF origin checks and CSP (nonce-based); set `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` or `frame-ancestors`, and similar headers; no `{@html}` on untrusted data; never log tokens, cookies, secrets, or request bodies; sanitize anything rendered from the backend; set cookies with the flags above. Handle open redirects in `redirectTo` (allow only same-origin relative paths).
- Environment: `GATEWAY_URL` and other server settings via `$env/dynamic/private`; only truly public values via `PUBLIC_` variables. Provide `.env.example` with placeholders only.
- Health endpoint (`/health`) for the container that does not call the backend.

## 6. Folder structure

```
frontend/
├── components/                    # Stencil package (Section 4)
│   ├── src/components/
│   └── stencil.config.ts
├── app/                           # SvelteKit app
│   ├── src/
│   │   ├── hooks.server.ts
│   │   ├── hooks.client.ts
│   │   ├── app.d.ts               # Locals, PageData, element typings
│   │   ├── lib/
│   │   │   ├── server/            # API client, session/cookie helpers (server-only)
│   │   │   ├── state/             # *.svelte.ts rune state (per-request instances)
│   │   │   ├── components/        # Svelte UI components (layout, forms, feedback)
│   │   │   ├── schemas/           # validation schemas and types
│   │   │   └── utils/             # formatting, dates, timezone helpers
│   │   ├── routes/
│   │   └── styles/                # design tokens (CSS variables), base styles
│   ├── static/
│   ├── tests/                     # unit and component tests
│   ├── e2e/                       # Playwright tests
│   └── svelte.config.ts / vite config
├── docs/api-contracts.md
├── Dockerfile
├── .env.example
└── README.md
```

Follow existing repository conventions where they conflict.

## 7. TypeScript and tooling standards

- Follow `docs/typescript-conventions.md` where it applies (strict mode, no `any`, no `@ts-ignore`, `@ts-expect-error` only with justification, `unknown` over `any`, runtime validation at boundaries). The draft may not fit the frontend exactly; report deviations.
- Scripts: `dev`, `build`, `preview`/`start`, `check` (`svelte-check`), `typecheck`, `lint`, `test`, `test:e2e`.
- Dependencies: keep them minimal. Expected: SvelteKit, Svelte 5, `@sveltejs/adapter-node`, Stencil, TypeScript, Vitest, Playwright, a validation library, an a11y test helper (for example `axe-core`). No UI framework, CSS framework, charting library, or form library without approval. **List every new dependency with its version in your plan and wait for approval.**
- Design: define a small token set (CSS custom properties for color, spacing, radius, type scale) with light and dark themes through `prefers-color-scheme`; WCAG AA contrast; friendly, clean visual style with consistent components; no external fonts or CDNs at runtime unless approved.

## 8. Accessibility, UX, and quality

- Semantic HTML, labeled form controls, programmatic error association (`aria-describedby`), focus management after navigation and actions, skip link, keyboard-only operation, `aria-live` regions for sync status and toasts, `prefers-reduced-motion`.
- Every page has loading (skeleton), empty (with a next-step action), and error states. Custom `+error.svelte` for `404`/`500`/`403`.
- Destructive or irreversible actions (archive, revoke, rotate secret, apply recommendation) need confirmation and explain the effect.
- No layout shift from custom elements before hydration (reserved space).
- Performance: avoid waterfalls (parallelize independent gateway calls in `load`), cap N+1 call patterns (for example the recent-activity feed uses at most a small fixed number of activities), and report any backend gap that forces extra calls.

## 9. Required tests and execution

Use Vitest for unit/component tests and Playwright for end-to-end tests. Use isolated test accounts and data; clean up afterwards.

Add automated tests for:

1. **Build health:** `npm run typecheck`, `svelte-check`, lint, and production build succeed with zero errors; the Stencil library builds and its spec tests pass. A grep check shows no `any`, `@ts-ignore`, `localStorage`/`sessionStorage` token usage, and no `{@html}` on untrusted data.
2. **API client:** header forwarding (Authorization, correlation ID), timeouts, error mapping for each status code, runtime validation rejects malformed responses, no secrets in thrown errors.
3. **Hooks and session:** cookie flags, refresh single-flight (concurrent requests trigger one refresh), refresh failure clears the session, redirect guards, `redirectTo` open-redirect protection.
4. **State isolation:** two concurrent server requests never share rune state; the sync controller starts/stops with its component and respects visibility, backoff, and `401`.
5. **Stencil components:** each component renders, updates on property change, shows empty/loading states, emits typed events, and meets accessibility basics.
6. **Form actions:** create activity (valid, invalid, backend `409/422/429/503` mapping), accept/reject invite, create integration and link (secret appears once and never again), login/register/select-tenant, record log, schedule update, recommendation apply/dismiss/refresh including `RECOMMENDATION_OUTDATED` handling. At least create-activity, accept-invite, and link-integration are also tested **with JavaScript disabled**.
7. **Security:** no token or secret appears in page HTML, client bundles, storage, URLs, or logs; CSP and security headers are present; a cross-origin form POST is rejected; another tenant's resource shows a not-found page (no data disclosure).
8. **Accessibility:** automated axe checks on every main page (no serious/critical violations) in light and dark themes; keyboard-only run through onboarding and creating an activity.
9. **End-to-end (Playwright, against the real stack through Docker Compose):** full onboarding (register, login, select tenant, first activity); log a completion and watch the dashboard update (including the syncing state); create an integration, link it, send a **signed partner webhook** (use a helper script) and see the log with its device source appear without a manual reload; two-user challenge flow (create, invite, accept, join, progress); recommendations flow (seed enough logs, refresh, apply, verify the schedule changed on the activity page); session refresh on an expired access token; logout; mobile viewport smoke test.

Actually run and report:

- Typecheck, `svelte-check`, lint, production build, Stencil build, and all test suites, with passed/failed/skipped counts and coverage if configured.
- The production server started from the **built output** and from Docker, `GET /health`, and a real page load through the stack.
- The full Playwright run against Docker Compose (attach the failing-test summary if any).
- Evidence for the security checks (the commands and outputs).

If a check cannot run because a dependency is unavailable, report the exact blocker and command/output. Never mark it passed if it was not run.

## 10. Docker Compose and documentation

- Add a multi-stage, non-root **Dockerfile** (build, then runtime with production dependencies and the build output) and add the frontend to root Docker Compose with the gateway URL and health check, preserving existing services, ports, and networks. Do not break any backend configuration.
- README: architecture decisions (BFF, httpOnly cookies, SSR safety for rune state, polling design), environment variables (placeholders only), install/dev/build/test commands, route and form-action list, component library usage and gallery, how to run e2e tests, security notes, **the S3 + CloudFront + container hosting layout and why**, backend gaps found, known limitations, and actual test results.
- `docs/api-contracts.md` (Section 0) kept up to date and referenced from the README.

## 11. Out of scope

- Native mobile apps, offline mode, i18n, payments, and notification delivery (email/push).
- Backend changes (new endpoints, WebSocket/SSE, CORS changes). Report gaps instead.
- Real wearable OAuth flows; partner events are simulated with the signed-webhook helper.
- AWS deployment itself (S3 sync, CloudFront, ECS, WAF, ACM). Document the layout only. Do not claim deployment is complete because the app runs locally.
- A full admin back office beyond the admin-only tenant summary.
- Converting backend services to TypeScript.

## 12. Definition of done

- The frontend is written in strict TypeScript, builds, typechecks, and passes lint with zero errors.
- All required routes exist and work against the real backend through the gateway, with loading, empty, and error states.
- Form actions for creating activities, accepting invites, and linking integrations work with and without JavaScript; the other listed actions work too.
- Stencil components (activity summary, challenge card, partner tile, chart widget) are built, tested, and used by the app.
- Application state uses runes only, with per-request instances and a passing isolation test.
- The dashboard updates after activity logs and external device events (with the polling/sync design and visible sync status).
- The recommendations page shows evidence and lets the user apply or dismiss; conflicts are handled.
- Tokens stay in httpOnly cookies; security tests pass; no secrets leak.
- Accessibility checks pass; documentation, Dockerfile, and Compose integration are done; all tests were actually run and reported.

## 13. Final report

Report:

1. Files created/modified (summary by folder) and verdicts on any pre-existing frontend files.
2. The architecture decisions taken (BFF, cookies, SSR state isolation, hosting layout) and their trade-offs, including the S3 deviation.
3. The contract inventory summary and the **backend gaps** found (missing endpoints, N+1 patterns, UTC analytics, no push channel) with the workaround used.
4. Routes, form actions, and components implemented.
5. How live updates and the syncing state work, and their limitations.
6. New dependencies (with versions) and Docker Compose changes.
7. Exact commands executed.
8. Test results with passed/failed/skipped counts for unit, component, Stencil, and Playwright suites, plus accessibility and security evidence.
9. Differences from `docs/typescript-conventions.md` discovered.
10. Assumptions made.
11. Blockers and remaining work.

Be factual. Never claim a test, build, page, or flow passed unless you actually ran and verified it.