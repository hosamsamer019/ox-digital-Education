# Phase 2.5.1 — Independent Security Review

- **Reviewer:** Independent Read-Only Research Subagent (`4b57b69c-449d-4641-b1a7-d1e028362a10`)
- **Date:** 2026-12-23
- **Scope:** Independent read-only audit of `googleDriveStream.service.ts`, `videoProvider.service.ts`, `course.controller.ts`, `course.routes.ts`, `InPlatformVideoPlayer.tsx`, `BrdUnifiedLecturePage.tsx`, and `.gitignore`.
- **Independent Readiness Verdict:** **`READY WITH LIMITATIONS`**
- **Critical / High Configuration-Security Gaps:** **`0` Critical, `0` High**

---

## 1. Independent Verification Summary

| Review Domain | Independent Verdict | Exact Code Evidence |
|---|---|---|
| Backend-only authentication & zero frontend credential exposure | **PASS** | `googleDriveStream.service.ts:66-203`; `0` matches in `apps/frontend/src/`; `InPlatformVideoPlayer.tsx:112-122`; `BrdUnifiedLecturePage.tsx:153-188`. |
| Credential & OAuth token non-leakage | **PASS** | `googleDriveStream.service.ts:53, 137-140, 162-176, 225, 290`; `course.controller.ts:2597-2618`. |
| Strict `drive.readonly` scope & pinned `OAUTH_TOKEN_URL` | **PASS** | `googleDriveStream.service.ts:5-6, 76, 94, 108, 130-131, 171`. |
| Token caching, single-flight deduplication & fail-closed refresh | **PASS** | `googleDriveStream.service.ts:53-54, 145-202, 234-237, 305-308`; `course.controller.ts:2510-2515`. |
| Strict Drive file ID validation & anti-substitution | **PASS** | `videoProvider.service.ts:18, 57-90`; `course.controller.ts:2300-2365`; `course.routes.ts:86-87`. |
| Pre-Drive authorization on GET, HEAD & Range | **PASS** | `course.routes.ts:48, 74-75`; `auth.middleware.ts:50-113`; `course.controller.ts:2306-2358`. |
| Video MIME allowlist on metadata & stream | **PASS** | `googleDriveStream.service.ts:17-31, 259-265, 336-347`; `course.controller.ts:2528-2534, 2574-2581`. |
| 206/416 Range semantics, 5 MB cap, 15s timeouts, disconnect aborts & security headers | **PASS** | `googleDriveStream.service.ts:8, 168-175, 218-231, 293-302, 310-316`; `course.controller.ts:2519-2616`. |
| Least-privilege design (no public links, no Domain-Wide Delegation) | **PASS** | JWT omits `sub` (`googleDriveStream.service.ts:128-134`); `supportsAllDrives=true` enabled (`:217, 289`). |
| Zero unapproved external/code/DB/Git mutations | **PASS** | Verified read-only throughout. |

---

## 2. Independent Findings Register

| Severity | Finding | Location | Mitigation / Recommendation |
|---|---|---|---|
| **Critical** | None | — | — |
| **High** | None | — | — |
| **Medium** | `.gitignore` does not block default GCP key filenames (`<project-id>-<12-hex>.json`) if saved outside `secrets/` | `.gitignore:28, 35-37` | Owner Setup Guide mandates storing JSON keys strictly outside the Git repository (or inside `secrets/`) and verifying `git status`. |
| **Medium** | `isGoogleDriveApiConfigured()` runs synchronous `fs.existsSync`/`fs.readFileSync`/`JSON.parse` on every Drive `/stream` request when file-based credentials are used | `course.controller.ts:2510`, `googleDriveStream.service.ts:87-89, 115-117` | Safe for local validation; cache parsed credentials in memory in a future hardening pass. |
| **Low** | `application/octet-stream` maps to `video/mp4` | `googleDriveStream.service.ts:24` | Mitigated by `X-Content-Type-Options: nosniff` + `Content-Security-Policy: default-src 'none'; sandbox`. |
| **Low** | Dead/unreferenced legacy Drive scraping helpers remain in `course.controller.ts` | `course.controller.ts:2093-2239` | Zero runtime callers; remove in a future cleanup pass. |
| **Low** | Concurrent `forceRefresh=true` bypasses single-flight deduplication; failed `forceRefresh` doesn't evict revoked `cachedToken`; malformed PEM may surface OpenSSL `err.code` | `googleDriveStream.service.ts:140, 150-201`, `course.controller.ts:2617` | Track for future hardening pass (no private key leakage). |
| **Low** | Only open-ended `bytes=start-` ranges are capped to 5 MB; explicit large closed ranges / range-less GETs are uncapped | `course.controller.ts:2557-2561` | Track for future hardening pass. |
| **Info** | Valid inline JSON missing required fields falls through to lower-precedence credential methods, whereas malformed JSON returns `null` | `googleDriveStream.service.ts:67-110` | Configure exactly one credential method. |
