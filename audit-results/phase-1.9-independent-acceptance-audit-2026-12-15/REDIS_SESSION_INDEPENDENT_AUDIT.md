# Phase 1.9 — Workstream A: Redis & Session Revocation Independent Audit

**Classification:** **`PARTIALLY VERIFIED`** *(Live Redis integration: **`BLOCKED`** under Section 3 read-only restrictions)*

---

## 1. Independently Verified Controls
1. **Awaited Initialization Before `listen()` Across All 5 Services:**
   - `services/auth-service/src/index.ts:38-47`
   - `services/user-service/src/index.ts:59-73`
   - `services/course-service/src/index.ts:96-107` (covers HTTP + Socket.IO)
   - `services/analytics-service/src/index.ts:45-54`
   - `services/ai-service/src/index.ts:524-533`
   All 5 call `initRedisForService('<service>').then(() => listen...).catch(() => process.exit(1))`.
2. **Deterministic Connection Readiness & Fail-Closed Revocation:**
   - `packages/shared/src/redis.ts:91-102`: `isRedisRequired()` is `true` in production or whenever `REDIS_URL` is set (`DISABLE_REDIS !== 'true'`); `getUsableClient()` strictly requires `redisClient.isReady === true`.
   - `packages/shared/src/redis.ts:194`: Missing or non-finite `iat` fails closed (`return true`).
   - All 5 HTTP `auth.middleware.ts` files (`auth:31,59-61`, `user:51,92-94`, `course:82,175,253-255`, `analytics:50,90-92`, `ai:104,162-164`) call `isSessionRevokedForUser` and map `SESSION_STORE_UNAVAILABLE` to `503` without leaking sensitive internals.
   - `services/course-service/src/socketAuth.ts:38,109-111` enforces identical revocation, `SESSION_STORE_UNAVAILABLE` rejection, authoritative DB account state (`deletedAt: null`), and `mustChangePassword`.

## 2. Independently Identified Remaining Gaps
| Severity | Location | Finding |
|---|---|---|
| **CRITICAL (Prod Ops)** | `docker-compose.production.yml:93-119, 207-228` | `user-service` and `analytics-service` omit `REDIS_URL` and `depends_on: redis` in production Compose; both will crash-loop (`exit 1`) in production. (`docker-compose.yml:57-58,90-91,106-107` also omits `depends_on: redis` for `user`, `course`, `analytics`.) |
| **HIGH** | `services/auth-service/src/controllers/auth.controller.ts:217-236` | `logout` wraps `blocklistToken` in a blanket `try/catch` that silently swallows `SessionStoreUnavailableError` and returns `200 OK` without blocklisting the refresh JTI. Additionally, `logout` does not revoke active 15m access tokens (standard JWT design, but notable). |
| **MEDIUM** | `services/auth-service/src/controllers/auth.controller.ts:251-270, 301-303` | `refreshToken` checks `isTokenBlocklisted` and calls `blocklistToken` non-atomically (concurrent refresh replay race), maps `SessionStoreUnavailableError` to `401` instead of `503`, and checks `user.deletedAt` rather than `verifyAuthoritativeAccountState`. |
| **MEDIUM** | `services/auth-service/src/controllers/auth.controller.ts:368-375, 546-555, 722-825` | `resetPassword`, `changePassword`, and `acceptInvitation` commit DB updates *before* calling `revokeAllUserSessions`; a Redis failure leaves the DB changed with prior sessions unrevoked. |
| **MEDIUM** | `packages/shared/src/redis.ts:26-31` | `reconnectStrategy` returns `false` whenever `NODE_ENV !== 'production'`; in `NODE_ENV=staging` with `REDIS_URL` set, a transient Redis drop permanently disconnects the client until restart. |
| **LOW** | `services/course-service/src/middlewares/auth.middleware.ts:131,167`; `auth-service/src/middlewares/auth.middleware.ts:18-56` | `course-service` skips DB/revocation checks if `decoded.isGuest === true` without `guestAssessmentId` (mitigated because issuer does not sign `isGuest` alone); `auth-service` omits explicit `isGuest`/`isExternalStudent` check (relies on DB lookup). |

## 3. Test-Quality Verdict
- Mocked tests exercise real `packages/shared/src/redis.ts` (via `__setRedisClientForTesting`), all 5 `verifyToken` middlewares, and `socketAuthMiddleware` (`EXIT=0`).
- **Live Redis Integration:** **`BLOCKED`** — automated suites run with `DISABLE_REDIS=true` to guarantee zero writes to `127.0.0.1:6385`; live cross-process Redis verification requires an authorized live integration pass.
