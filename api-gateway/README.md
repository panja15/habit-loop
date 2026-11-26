# HabitLoop API Gateway (TypeScript)

Centralized Express.js reverse proxy gateway for HabitLoop microservices with Consul service discovery, JWT verification, rate limiting, and correlation ID propagation.

## TypeScript Setup & Scripts

Migrated to strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `NodeNext` ES Modules with `.js` relative import specifiers), separate `tsconfig.build.json` emitting to `dist/`, ESLint (`no-explicit-any`, `no-non-null-assertion`), and `tsx --test` running `node:test`.

```bash
npm run dev         # tsx watch src/server.ts
npm run build       # tsc -p tsconfig.build.json -> dist/
npm start           # node dist/server.js
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm test            # tsx --test test/gateway.test.ts
```

## Notes
- The gateway has no database; `src/config/db.ts` is intentionally absent.
- Preserves exact pre-migration routing, proxy error shapes, JWT validation, rate limit settings, and Consul discovery/fallback behavior.
