# Authentication & Account Tests (Phase 1.12)

## 1. Synthetic Account Matrix Summary
11 synthetic accounts created exclusively inside `ox_digital_disposable_p112` (`127.0.0.1:5436`) across 2 synthetic institutions (`OX-P112-A`, `OX-P112-B`). Credentials stored strictly in local gitignored file `TEST_ACCOUNTS_LOCAL_ONLY.txt` (never printed in reports or logs).

## 2. Live Authentication & Redis Revocation Results (14 / 14 PASSED)
- All 8 active role logins (`managerA`, `accountantA`, `teacherA`, `studentOnlineA`, `studentCenterA`, `parentA`, `managerB`, `studentOnlineB`): **HTTP `200` + JWT + `HttpOnly` `refreshToken` cookie**.
- All 4 negative boundary tests (`nonPmAdminA` on `PRIMARY_MANAGER`, `legacyPmA` on `PRIMARY_MANAGER`, `disabledStudentA`, wrong password): **HTTP `401`**.
- **Live Redis Refresh-Token Rotation Replay:** First `POST /api/auth/refresh-token` with `Cookie: refreshToken=...` → **`200`**; immediate replay of the same cookie → **`401`** (atomic `claimTokenJtiOnce` in live Redis `127.0.0.1:6386`).
- **Live Redis Cross-Service Logout Revocation (Bug Discovered & Fixed in Phase 1.12):**
  - *Before fix:* `POST /api/auth/logout` only blocklisted `refreshToken` cookie; Bearer access JWT remained valid (`200`) on `/api/auth/me` and other services for up to 15 minutes!
  - *After fix (`services/auth-service/src/controllers/auth.controller.ts:237-253`):* `logout` also verifies the Bearer/cookie access token and calls `revokeAllUserSessions(userId)` in Redis. Verified live: immediately after logout, the revoked Bearer JWT returns **`401`** across `auth-service` (`4001`), `user-service` (`4002`), `course-service` (`4004`), and `analytics-service` (`4005`).
- **Open Medium Note (Adversarial Review):** `isSessionRevokedForUser` uses `iat <= revokedAtSec`; re-logging in within the exact same wall-clock second after logout can produce a token with `iat === revokedAtSec`. Logged for follow-up hardening (use `iat < revokedAtSec` or millisecond precision / per-access-token `jti`).
