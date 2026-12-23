# Phase 2.5.1 — Service Account Security Review

This review evaluates how `services/course-service` handles Google Drive Service Account credentials, OAuth tokens, and error boundaries.

---

## 1. Security Verification Matrix

| Control | Status | File:Line Evidence | Notes |
|---|---|---|---|
| Credentials processed exclusively on backend | **PASS** | `googleDriveStream.service.ts:66-203` | Zero Drive credential/API references exist anywhere in `apps/frontend/src/`. |
| Private keys never sent to frontend or returned by API | **PASS** | `googleDriveStream.service.ts:137-140`, `course.controller.ts:155-171, 2515-2625` | `private_key` is used solely by `crypto.createSign('RSA-SHA256')`. No endpoint serializes credentials or Drive URLs to students. |
| OAuth access tokens never exposed in URLs or browser responses | **PASS** | `googleDriveStream.service.ts:53, 225, 290` | Access token stays in module-scoped memory and is sent only in `Authorization: Bearer` headers to `https://www.googleapis.com/drive/v3/files/...`. |
| Scope restricted to read-only | **PASS** | `googleDriveStream.service.ts:5, 130` | Hardcoded `https://www.googleapis.com/auth/drive.readonly`. |
| `token_uri` pinned against SSRF / key exfiltration | **PASS** | `googleDriveStream.service.ts:6, 76, 94, 108, 171` | Always pinned to `https://oauth2.googleapis.com/token`; JSON `token_uri` is ignored. |
| Token caching & single-flight deduplication | **PASS** | `googleDriveStream.service.ts:53-54, 144-203` | 60-second pre-expiry buffer (`expiresAtMs - 60_000`) and `inFlightTokenPromise` deduplication prevent concurrent token storms. |
| Token refresh failures fail closed | **PASS** | `googleDriveStream.service.ts:155-159, 177-188` | Missing creds throw `DRIVE_API_NOT_CONFIGURED` (`503`); failed OAuth throws `DRIVE_AUTH_FAILED` (`502`); `inFlightTokenPromise` always cleared in `finally`. |
| Error responses do not leak secrets or upstream bodies | **PASS** | `googleDriveStream.service.ts:239-265, 310-347`, `course.controller.ts:2597-2624` | Fixed error codes + localized Arabic user messages only. |

---

## 2. Non-Blocking Hardening Observations

1. **Medium — Per-Request Synchronous Disk I/O (`googleDriveStream.service.ts:87-89, 115-117`):**
   `streamLessonVideo` calls `isGoogleDriveApiConfigured()` on every GET/HEAD/Range request, which invokes `fs.existsSync` + `fs.readFileSync` + `JSON.parse` synchronously when `GOOGLE_DRIVE_SERVICE_ACCOUNT_FILE` or `GOOGLE_APPLICATION_CREDENTIALS` is used. Safe for initial local verification; caching parsed credentials in memory is recommended in a future pass.
2. **Low — `forceRefresh` Edge Cases (`googleDriveStream.service.ts:145-202`):**
   - Concurrent `forceRefresh=true` calls (e.g., if Google revokes a token mid-burst) bypass `inFlightTokenPromise`.
   - If a `forceRefresh=true` call fails, a revoked `cachedToken` is not explicitly cleared (though subsequent `401` retries will still trigger `forceRefresh=true`).
   - If a malformed PEM key causes `signer.sign()` to throw an OpenSSL error with a `.code` property (e.g., `ERR_OSSL_*`), `course.controller.ts:2617` returns `error: driveErr?.code` (does not leak private key material, only the OpenSSL error code name).
