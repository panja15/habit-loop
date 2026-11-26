# HabitLoop TypeScript Conventions

> **Status: draft.** Written from the Analytics Service specification, not from its finished code. Before relying on it, compare each section with the real `analytics-service` (tsconfig, scripts, Dockerfile, shared-file ports, test setup). Where the code differs, **the code wins**: update this document and note the change. The Sequelize section is a proposal and is finalized by the Recommendation Service.

## 1. Scope

- `analytics-service` is the first TypeScript service and the reference for all others.
- Other services migrate to TypeScript one at a time, with no behavior changes.
- Every service keeps the same folder layout as `user-service` (`clients/`, `config/`, `controllers/`, `middlewares/`, `models/`, `routes/`, `schema/`, `services/`, `utils/`) plus `types/` and `src/app.ts` / `src/server.ts`.

## 2. Language and module settings

- ES Modules only: `"type": "module"` in `package.json`. No CommonJS.
- `tsconfig.json` (typecheck, includes tests):
  - `strict: true`
  - `noUncheckedIndexedAccess: true`
  - `noImplicitOverride: true`
  - `noFallthroughCasesInSwitch: true`
  - `forceConsistentCasingInFileNames: true`
  - `module` and `moduleResolution`: `NodeNext`
  - `target`: ES2022 (or the repo's Node level)
- `tsconfig.build.json` extends it, excludes tests, and outputs to `dist/` (gitignored).
- **Relative imports keep the `.js` extension**, even though the source file is `.ts`:

```ts
import { logger } from '../utils/logger.js';
```

## 3. Scripts (same names in every service)

| Script | Purpose |
|---|---|
| `dev` | Watch mode (for example `tsx watch src/server.ts`) |
| `build` | `tsc -p tsconfig.build.json` |
| `start` | `node dist/server.js` |
| `typecheck` | `tsc --noEmit` |
| `lint` | ESLint with `typescript-eslint` |
| `test` | Existing test runner running `tests/**/*.test.ts` |

## 4. Type rules

- No `any`. Use `unknown` and narrow.
- No `@ts-ignore`. `@ts-expect-error` only with a comment explaining why.
- No non-null assertions (`!`) and no double casts (`as unknown as T`) unless justified in a comment.
- Lint rules enforce the above (`no-explicit-any`, `no-non-null-assertion`).
- A type error that cannot be fixed without changing behavior is reported, not silenced.

## 5. Runtime validation at every boundary

Static types do not protect against bad external data. Validate:

- HTTP bodies, query strings, and route parameters
- Environment variables (typed config object, validated at startup, fail fast with a non-secret message)
- RabbitMQ messages
- Responses from other services' APIs
- Items read from DynamoDB

Use the same validation library as `user-service`. Derive types from the validators where the library supports it; otherwise write interfaces beside the schemas.

## 6. Express typing

Augment `Request` once in `src/types/` (declaration merging):

```ts
// src/types/express.d.ts
import 'express';

declare module 'express-serve-static-core' {
  interface Request {
    auth: { userId: string; tenantId: string; role: Role };
  }
}
```

`Role` is a union of the exact role names used by the User Service. `req.auth` is set only by the auth middleware from the verified JWT.

## 7. Shared folders: `clients/`, `config/`, `utils/`

These stay functionally identical across all services:

- Same file base names, exports, and behavior (`consul.client`, `index`, `db`, `appError`, `logger`, `token`, `correlationId.middleware`, `validate.middleware`).
- Only env-driven values (service name, port, database name) may differ.
- Do not add files or change behavior. Add types only.
- Between TypeScript services, shared files are verified with `diff` against the Analytics ports. Against the JavaScript originals, verify with a mapping table and behavior tests.
- `config/db.ts` is the one allowed difference: a DynamoDB client in Analytics, a Sequelize instance in Sequelize-based services.

Service-specific code never goes in these folders (broker code, upstream HTTP helpers, and business logic go in `services/`).

## 8. Messaging code

- Broker code lives in `services/messaging/`, not in `clients/`.
- Event payload types live in `src/types/` and must match `docs/events.md`.
- Consumers validate messages, reject malformed ones without requeue, and acknowledge only after the database write succeeds.

## 9. Docker

Multi-stage Dockerfile, consistent across services:

1. Build stage: `npm ci`, `npm run build`.
2. Runtime stage: production dependencies only plus `dist/`, non-root user, `node dist/server.js`.

No secrets baked into images. Docker Compose ports, environment variables, health checks, and Consul registration stay unchanged by the migration.

## 10. Tests

- Test files are TypeScript (`tests/**/*.test.ts`) and run in the existing test framework. If that framework cannot run TypeScript with ES modules, record the chosen alternative and why here.
- Tests of a migrated service must keep the same assertions and counts as before the migration.
- Add `typecheck` and `build` to the checks that must pass.

## 11. Sequelize (finalized by Recommendation Service)

- Define models as ES classes extending `Model<InferAttributes<T>, InferCreationAttributes<T>>`:
  - Use `Model<InferAttributes<T, { omit: "assocProp" }>, InferCreationAttributes<T, { omit: "assocProp" }>>` whenever declaring `NonAttribute` association properties.
  - Declare every column attribute with the `declare` keyword so TypeScript ES2022 class fields (`useDefineForClassFields`) do **not** emit runtime properties shadowing Sequelize getters/setters:

```ts
import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";

export class Recommendation extends Model<
  InferAttributes<Recommendation>,
  InferCreationAttributes<Recommendation>
> {
  declare id: CreationOptional<string>;
  declare tenantId: string;
  declare status: CreationOptional<"pending" | "applied">;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
```

- Use `CreationOptional<T>` for PKs, `defaultValue` columns, and timestamps (`createdAt`, `updatedAt`).
- Use `ForeignKey<T>` and `NonAttribute<U>` for associations initialized in `src/models/index.ts`.
- Type transactions using `Transaction` from `sequelize` (`sequelize.transaction(async (transaction: Transaction) => ...)`).
- Type parameterized raw SQL (such as atomic `INSERT ... ON CONFLICT DO UPDATE` upserts, `UPDATE ... RETURNING *` atomic claims, or DDL partial unique indexes) using `sequelize.query<RowType>(sql, { bind: [...], type: QueryTypes.SELECT | QueryTypes.INSERT, transaction })`. Zero `any`.
- Partial unique indexes (for example `WHERE status = 'pending'`) are ensured idempotently in `syncDB()` via `CREATE UNIQUE INDEX IF NOT EXISTS ...` because `Model.init({ indexes })` does not emit partial `WHERE` predicates cleanly across Sequelize v6 schemas.
- Migrations and seeders may stay JavaScript if CLI tooling requires it, or use idempotent DDL/sync consistent with existing services.

### Sequelize TypeScript Pitfalls Found
1. **Zod + `.passthrough()` / `.transform()` variance**: Passing `ZodType<T, ZodTypeDef, unknown>` instead of `ZodSchema<T>` avoids TypeScript rejecting `.default()` and `.transform()` schemas. Putting `.passthrough()` inside a `z.union` prevents `"field" in raw` narrowing because `unknown` index signatures leak across union branches.
2. **`declare` vs runtime properties**: Missing `declare` on Sequelize `Model` properties breaks `.get()` / `.toJSON()` / `update()` under `target: "ES2022"`.
3. **JSONB complex columns**: Explicit interfaces (`ProposedSchedule`, `ScheduleSnapshot`) on `Model` fields plus strict ESLint `no-explicit-any` avoid unsafe `object` casts.
4. **Tests vs `strict` `no-non-null-assertion`**: Guard optional test array elements cleanly instead of using `!`.

## 12. Migrating a JavaScript service

Use the migration prompt, one service at a time, with these rules:

- No behavior changes: same routes, responses, errors, logs, schema, events, and environment variables.
- Baseline (lint, tests, startup, `/health`) before; the same results after.
- Bugs found are reported, not silently fixed.
- Suggested order: `api-gateway`, then `activity-service`, `challenge-service`, `integration-service`, and `user-service` last.

## 13. Lessons learned

### Audit Findings: `analytics-service` vs This Conventions Document
- `analytics-service/tsconfig.json` includes `strict: true`, `NodeNext`, `ES2022`, and `forceConsistentCasingInFileNames: true`, but omits `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, and a separate `tsconfig.build.json`.
- `analytics-service` lacks `typecheck` and `lint` scripts (ESLint is not installed there) and uses `any` / `!` in several files (`consul.client.ts`, `dynamodb.ts`, `rabbitmq.client.ts`, `logger.ts`, `server.ts`, `analytics.controller.ts`).
- `analytics-service` attaches `req.user` (`{ sub, tenantId, role }`) inline in `auth.middleware.ts`, uses `utils/api-error.ts` (`ApiError`) + `utils/api-response.ts`, places RabbitMQ code in `src/clients/rabbitmq.client.ts`, omits `validate.middleware.ts`, runs as root in `Dockerfile`, and places tests in `src/app.test.ts`.
- `recommendation-service` enforces the full stricter standard here (`eslint` + `typescript-eslint`, `tsconfig.build.json`, `req.auth` in `src/types/express.d.ts`, `AppError`, `validate.middleware.ts`, `services/messaging/`, non-root `Dockerfile`, `tests/**/*.test.ts`).

### Migration Notes: `api-gateway`
- **No database**: `src/config/db.ts` is intentionally omitted.
- **`http-proxy-middleware` v4 callbacks**: Parameterize `createProxyMiddleware<Request, Response>({ ... })` and narrow `res` in `on.error` (`Response | Socket`) with `"headersSent" in res` instead of `any` or casts.
- **`node:test` + TypeScript**: `tsx --test test/gateway.test.ts` runs existing `node:test` suites cleanly on both Node 22 and Node 26 without rewriting assertions to another runner.
- **`req.user` preservation**: Existing gateway middleware sets `req.user = { id, tenantId, role }`; kept on `express-serve-static-core` `Request` to preserve zero behavior change.