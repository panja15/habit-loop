# @tushar.panja15/habitloop-component

Reusable StencilJS web components for HabitLoop.

## Components

- `<hl-activity-summary>` — Habit summary card with streak, schedule text, and `hlLog` / `hlOpen` events.
- `<hl-challenge-card>` — Challenge card with visibility badge, progress bar, date range, and `hlJoin` / `hlOpen` events.
- `<hl-partner-tile>` — Partner integration tile (`mock`, `strava`, `fitbit`, `apple_health`, `google_fit`) with `hlManage` event.
- `<hl-chart-widget>` — Pure-SVG bar/line chart with `role="img"`, accessible hidden `<table>`, empty/loading states, and `hlPointSelect` event.

## Development

From `frontend/`:

```bash
npm run build --workspace=stencil-component
npm run test --workspace=stencil-component
npm run typecheck --workspace=stencil-component
```

## Usage

```ts
import { defineCustomElements } from '@tushar.panja15/habitloop-component/loader';

defineCustomElements(window);
```

## Publishing to npm

1. Update `"name"` in `package.json` to a scope/package name you own.
2. Add `"files": ["dist", "loader"]` to `package.json`.
3. Build and publish from `frontend/`:

```bash
npm run build --workspace=stencil-component
npm login
npm publish --workspace=stencil-component --access public
```
