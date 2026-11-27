# HabitLoop Frontend

SvelteKit 5 (`adapter-node` BFF + Svelte 5 runes) + StencilJS Web Components (`@tushar.panja15/habitloop-component`), written in strict TypeScript.

## Architecture

- **BFF Security Model**: Browser traffic only communicates with the SvelteKit server (`frontend/app`). Tokens (`hl_access`, `hl_refresh`, `hl_tenants`) are stored in `httpOnly`, `SameSite=Lax` cookies. The browser never calls the API Gateway directly.
- **Single-Flight Token Refresh**: `hooks.server.ts` and `src/lib/server/api/client.ts` deduplicate concurrent `/api/v1/auth/refresh` requests for single-use rotated refresh tokens.
- **Svelte 5 Runes Per-Request State**: `SessionState`, `ToastState`, and `DashboardSyncState` are instantiated per component tree via Svelte context (never module-level server `$state`).
- **Hosting (Option A)**:
  - SSR / Form Actions / `/api/dashboard` BFF run inside `node build/index.js` (`frontend/Dockerfile`).
  - Static `build/client` assets can be uploaded to S3/CloudFront and served via `ASSETS_BASE_URL` (`kit.paths.assets`).

## Local Development

```bash
cd frontend
npm install
npm run build --workspace=components
npm run dev --workspace=app
```

Environment variables (see `.env.example`):

- `API_GATEWAY_URL` (default `http://localhost:8000`; `http://api-gateway:3000` inside Compose)
- `ASSETS_BASE_URL` (optional CDN origin for `kit.paths.assets` & CSP)
- `COOKIE_SECURE` (`true` behind HTTPS, `false` for local HTTP)

## Verification Commands

```bash
npm run build --workspace=components
npm run test --workspace=components
npm run typecheck
npm run check
npm run lint
npm run test --workspace=app
npm run build --workspace=app
```

## Known Backend Gaps & Workarounds

1. **Analytics missing `/timing`, filtered `/trends`, & `/tenant/summary`**: `/analytics` aggregates `/users/:userId/trends` into daily/weekly UTC buckets and displays an unavailability notice for missing endpoints.
2. **No WS/SSE push**: `/dashboard` uses `/api/dashboard` with `15s` visible polling, `visibilitychange` pause, exponential backoff, and `1.5s` fast-polling after optimistic activity logging.
3. **No global recent-logs endpoint**: `/api/dashboard` fans out logs across the top 5 active activities in parallel.
4. **Challenge invites**: Requires `invitedUserId` UUID because no user-search endpoint is exposed.
