# Phase 1.10 — Workstream A: Redis & Session Revocation Remediation (`SEC-10`)

**Classification:** **`PARTIALLY VERIFIED`** *(Code-level controls verified via mocked behavioral tests; live Redis integration & `docker-compose.production.yml` `REDIS_URL` are outside Phase 1.10 boundaries)*

---

## 1. Remediations Implemented
- **`packages/shared/src/redis.ts`:**
  - `reconnectStrategy` (`L26-34`): Uses bounded backoff `Math.min(retries * 100, 3000)` whenever `isRedisRequired()` is `true` (production, staging, or configured `REDIS_URL` in local dev) so transient drops recover without disabling reconnection permanently, while `getUsableClient()` requires `isReady === true` (failing closed `503` during disconnect and never restoring revoked tokens).
  - `assertSessionStoreAvailable(operation)` (`L98-105`): Pre-flight guard before PostgreSQL password mutations so a known Redis outage fails closed with `503 SESSION_STORE_UNAVAILABLE` prior to DB write.
  - `claimTokenJtiOnce(jti, expiresInSecs)` (`L107-135`): Atomic single-use JTI claim via Redis `SET key "true" NX EX ttl` (with atomic in-memory Map fallback when Redis is not required).
  - Rebuilt `packages/shared` (`tsc`, `EXIT=0`).
- **`services/auth-service/src/controllers/auth.controller.ts`:**
  - `logout` (`L217-245`): Separates JWT verification from `blocklistToken`; NEVER swallows `SessionStoreUnavailableError` — returns `503 SESSION_STORE_UNAVAILABLE` without clearing the cookie or reporting `200 OK`.
  - `refreshToken` (`L247-325`): Requires BOTH `decoded.userId` AND `decoded.jti` (adversarial fix — closes missing-`jti` replay bypass), checks `isSessionRevokedForUser`, atomically claims `decoded.jti` via `claimTokenJtiOnce`, returns uniform `401 Invalid refresh token` for user/session errors, and maps `SessionStoreUnavailableError` to `503 SESSION_STORE_UNAVAILABLE`.
  - `resetPassword` (`L375-410`) & `changePassword` (`L565-635`): Run `assertSessionStoreAvailable` BEFORE `bcrypt.hash` + `db.user.update`, never swallow `SessionStoreUnavailableError` in `blocklistToken`, and return `503 SESSION_STORE_UNAVAILABLE` on revocation failure.

## 2. Explicit Consistency Model
PostgreSQL and Redis do not share a distributed two-phase commit transaction. The implemented model is **pre-flight fail-closed + post-commit mandatory revocation**: known Redis outages are rejected (`503`) before mutating PostgreSQL; if a transient Redis drop occurs in the narrow window after DB commit, the endpoint fails closed with `503` (never reporting `200 OK`).

## 3. Test Evidence & Remaining Limitations
- **Verified (`services/auth-service/test/phase1_10_auth_redis_closure.test.ts` — 3/3 PASS):** `logout` 200 vs 503, concurrent `Promise.all` `refreshToken` `[200, 401]`, missing `jti` -> `401`, `refreshToken` 503 on Redis outage, `changePassword` 503 before `db.user.update`, and Redis disconnect/recovery preserving revocation.
- **Limitations:** Live Redis integration (`127.0.0.1:6385`) not executed in automated Vitest (`DISABLE_REDIS=true`); `logout` does not revoke active 15m access tokens; `docker-compose.production.yml` `REDIS_URL` for `user`/`analytics` awaits production ops authorization.
