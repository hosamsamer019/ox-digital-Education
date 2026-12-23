# Application RLS Compatibility Assessment

## 1. Shared Database Client (`packages/database/src/index.ts`)
- All 4 backend services (`course-service`, `user-service`, `analytics-service`, `ai-service`) import the singleton `db` Proxy from `packages/database/src/index.ts`.
- `prismaClientSingleton()` connects via a single `DATABASE_URL` (and optional `DIRECT_URL`) validated against `validateDatabaseTarget()`.
- **Session Context Hooks:** Source search across `services/*/src/**/*.ts` and `packages/*/src/**/*.ts` confirmed **ZERO** occurrences of `SET LOCAL`, `set_config`, `app.current_*`, or Prisma `$extends` RLS middleware.
- **Connection Pooling:** Because no per-request PostgreSQL session variables (`SET LOCAL` / `SET`) are set on pooled connections, there is **no risk of PostgreSQL session-variable tenant leakage** across pooled connections. Conversely, PostgreSQL itself has no visibility into the active HTTP request's `institutionId` or `userId`.

## 2. Per-Service Compatibility Matrix

| Service | DB Access Layer | Role on Disposable DB | Owns Tables / `BYPASSRLS` | Risk After Enabling RLS on Disposable DB | Risk on Prod/Staging with Restricted Role |
|---|---|---|---|---|---|
| `user-service` | `packages/database` (`db`) | `ox_verify` | Yes / `true` | **NONE** (all queries succeed) | **CRITICAL BREAKAGE** (default-deny on `User`, `UserSession`, `Notification`, etc.) |
| `course-service` | `packages/database` (`db`) | `ox_verify` | Yes / `true` | **NONE** (all queries succeed) | **CRITICAL BREAKAGE** (default-deny on `Course`, `Lesson`, `Payment`, `ProcessedMedia`, `Exam`, etc.) |
| `analytics-service` | `packages/database` (`db`) | `ox_verify` | Yes / `true` | **NONE** (all queries succeed) | **CRITICAL BREAKAGE** (default-deny on `Payment`, `DailyPlatformStats`, `StudentRiskHistory`, etc.) |
| `ai-service` | `packages/database` (`db`) | `ox_verify` | Yes / `true` | **NONE** (all queries succeed) | **CRITICAL BREAKAGE** (default-deny on `ChatSession`, `ChatMessage`, `SavedMathSolution`, etc.) |

## 3. Conclusion
- Enabling RLS on `ox_digital_disposable_verify` is **100% compatible** with all 4 services because they connect as `ox_verify` (table owner + `SUPERUSER` + `BYPASSRLS`).
- Tenant isolation remains an **application-layer responsibility** (not PostgreSQL RLS).
