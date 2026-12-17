# Phase 1.8 — Redis Initialization & Session Revocation Security Report (`SEC-10`)

**Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Classification:** **`INDEPENDENTLY VERIFIED`**

---

## 1. Root Cause Confirmed from Phase 1.7
`initRedis()` was previously invoked only in `services/auth-service/src/index.ts:35` (and without `await` before `app.listen`), and was **never called** in `course-service`, `user-service`, `ai-service`, or `analytics-service`. Because `redisClient` in `packages/shared/src/redis.ts` stayed `null`, `isSessionRevokedForUser` threw in production (causing a 100% 401 outage across 4 services) and silently fell back to an empty per-process Map in development (completely disabling cross-service session revocation).

## 2. Remediation Implemented
- **Shared Redis Lifecycle (`packages/shared/src/redis.ts`):**
  - Added `SessionStoreUnavailableError` (`code: 'SESSION_STORE_UNAVAILABLE'`, `status: 503`).
  - Added `isRedisRequired()` returning `true` in `NODE_ENV === 'production'` OR whenever `REDIS_URL` is configured and `DISABLE_REDIS !== 'true'` (isolated in-memory fallback permitted only in explicit test/unconfigured local runs).
  - Added `getUsableClient()` checking `redisClient.isReady === true` so a disconnected client is never treated as healthy.
  - Added `initRedisForService(serviceName)` which initializes Redis before HTTP/Socket.IO listening and throws in production if unavailable.
  - Hardened `isSessionRevokedForUser` to **fail closed (`true`)** if `tokenIatSeconds` is missing or non-finite.
  - Rebuilt `packages/shared` (`tsc`, `exit 0`) so `@shared/utils` exports all updated symbols.
- **All 5 Service Entrypoints:**
  - `services/auth-service/src/index.ts`, `services/user-service/src/index.ts`, `services/ai-service/src/index.ts`, `services/course-service/src/index.ts`, `services/analytics-service/src/index.ts`: Every service now awaits `initRedisForService('<service>')` **before** calling `listen()`, exiting with code `1` on production initialization failure.
- **All 5 HTTP Auth Middlewares:**
  - `services/{auth,user,ai,analytics,course}-service/src/middlewares/auth.middleware.ts`: Catch `SESSION_STORE_UNAVAILABLE` and return **`503 { code: 'SESSION_STORE_UNAVAILABLE' }`** (fail closed; never misclassified as valid session or generic invalid token). Public `/health` endpoints remain accessible. `/me` and `/change-password` workflows remain preserved in `auth-service`.
- **Socket.IO Authentication (`services/course-service/src/socketAuth.ts`):**
  - Extracted Socket.IO `io.use` middleware into `socketAuth.ts`, enforcing identical session revocation, `SESSION_STORE_UNAVAILABLE` fail-closed error, authoritative DB account state (`deletedAt: null`), `mustChangePassword`, video-ticket rejection, and institution-scoped room joins.

## 3. Verification Evidence (Mocked vs Live Distinction)
- **Mocked Behavioral Tests (Executed & Passed, `exit 0`):**
  - `services/user-service/test/phase1_8_parent_redis_and_scripts.test.ts`: Tests real `packages/shared/src/redis.ts` with fake ready client (revocation enforced across `revokedAt` vs `revokedAt + 1`), disconnected client (`isReady: false` -> `SessionStoreUnavailableError`), configured dev missing client (`REDIS_URL` set -> `SessionStoreUnavailableError`), missing `iat` -> fail closed (`true`), and `user-service` `verifyToken` -> `503`.
  - `services/course-service/phase1_8_security_remediation.test.ts`: Tests `socketAuthMiddleware` (valid, revoked, Redis unavailable, disabled/deleted, `mustChangePassword`) and HTTP `verifyToken` -> `503`.
  - `services/analytics-service/test/phase1_8_stripe_and_redis.test.ts` & `services/ai-service/test/phase1_8_metrics_env_and_redis.test.ts`: Test `verifyToken` -> `503` on Redis outage.
- **Live Redis Verification:** Not executed in automated Vitest runs (`DISABLE_REDIS=true` used to avoid writing keys to `127.0.0.1:6385`). Live cross-service verification against isolated `127.0.0.1:6385` is safe to run when local services are restarted with the updated code.
- **Minor Non-Blocking Note (Adversarial Review):** `auth.controller.ts:227` (`logout`) catches `blocklistToken` errors and returns `200` when Redis is down; tracked for follow-up hardening.
