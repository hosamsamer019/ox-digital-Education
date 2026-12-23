# Phase 2.4.1 — Independent Backend Security Audit

- **Date:** 2026-12-17
- **Audited Files:**
  - `services/course-service/src/services/videoProvider.service.ts`
  - `services/course-service/src/services/googleDriveStream.service.ts`
  - `services/course-service/src/controllers/course.controller.ts`
  - `services/course-service/src/routes/course.routes.ts`
  - `services/course-service/src/middlewares/auth.middleware.ts`
  - `services/course-service/src/middlewares/staticUploads.middleware.ts`
- **Backend Security Verdict:** **NOT ACCEPTED** (pending remediation of `HIGH-1` and `HIGH-3`, plus `MEDIUM-3/4/5`)

## A. Provider URL Classification (`videoProvider.service.ts:20-104`)
- **Verified Strong:**
  - Uses `new URL(trimmed)` strict parsing (`lines 43-47`), rejecting malformed URLs (`MALFORMED_URL`).
  - Exact hostname matching (`drive.google.com`, `docs.google.com`, `youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtube-nocookie.com`, `www.youtube-nocookie.com`, `youtu.be`, `www.youtu.be`) blocks lookalike domains such as `evil-drive.google.com.attacker.test` or `youtube.com.evil.com`.
  - Strict regex validation for Drive IDs (`^[A-Za-z0-9_-]{10,128}$`) and YouTube IDs (`^[A-Za-z0-9_-]{11}$`).
  - Rejects `javascript:`, `file:`, `data:` schemes (`lines 49-51`).
  - Unsupported providers (e.g., Vimeo, arbitrary domains) return `{ provider: 'unsupported', reason: 'UNSUPPORTED_PROVIDER' }`.
- **Gaps Identified (`LOW-1`):**
  - Does not reject URLs with embedded credentials (`parsed.username || parsed.password`), e.g. `https://user:pass@drive.google.com/file/d/...`.
  - Does not reject non-standard ports (`parsed.port`), e.g. `https://www.youtube.com:8443/watch?v=...`.
  - Accepts cleartext `http:` (`line 49`) instead of requiring `https:` for external providers.
  - Local path branch (`lines 28-40`) does not reject backslashes (`\`).
  - Rejects common multi-account Drive URLs (`/file/u/0/d/<id>/view`) and `drive.usercontent.google.com/download?id=<id>`.

## B. Local Media Streaming Security (`course.controller.ts:2309-2374`)
- **CRITICAL/HIGH Defect (`HIGH-1` — Blocks Acceptance):**
  - `streamLessonVideo` (`lines 2309-2329`) resolves `classified.localRelPath` under `uploads/` and checks only `resolvedFile.startsWith(uploadsRoot + path.sep)` and `fs.existsSync(resolvedFile)`.
  - Unlike `staticUploads.middleware.ts` (Phase 1.8 SEC-05), it does **NOT**:
    1. Block `PRIVATE_UPLOAD_SUBDIRECTORIES` (`assessment-assets/`),
    2. Resolve symlinks via `fs.realpathSync`, or
    3. Enforce a video-only extension allowlist (non-video files default to `video/mp4` at line 2328 and stream raw bytes).
  - A teacher setting `videoUrl: "/uploads/assessment-assets/<uuid>.png"` can read private assessment assets via `/api/courses/lessons/:id/stream`.

## C. Google Drive API v3 Streaming (`googleDriveStream.service.ts` & `course.controller.ts:2377-2449`)
- **HIGH Defect (`HIGH-3` — Blocks Acceptance):**
  - `googleDriveStream.service.ts:214, 275` and `course.controller.ts:2391, 2419` reflect the upstream Google Drive `Content-Type` header directly into `res.setHeader('Content-Type', ...)` without a video MIME allowlist. A Drive file with `text/html` or `image/svg+xml` MIME type would be served with active content MIME type from the platform's own origin.
- **MEDIUM Defect (`MEDIUM-4`):**
  - Open-ended `Range: bytes=0-` is forwarded unbounded as `bytes=0-${meta.size - 1}` (`line 2409`), risking multi-hundred-MB single upstream requests and Nginx `proxy_read_timeout 300s`.
  - `fetchDriveFileMetadata()` is called on every single range request with zero caching.
  - When `meta.size === 0`, line 2410 accepts `bytes=-` (empty start and end).
  - Upstream `416` responses do not propagate `Content-Range: bytes */<size>`.
- **LOW Defects (`LOW-3`):**
  - `getDriveAccessToken()` has no single-flight promise deduplication on concurrent cold starts.
  - `token_uri` from JSON credentials is not pinned/validated against `https://oauth2.googleapis.com/token`.
  - `req.on('close', () => abortController.abort())` (`line 2386`) can fire prematurely in Node 18+ if a request body is drained before response completion; `res.on('close', () => { if (!res.writableEnded) ... })` should be used.
  - `course.controller.ts:2470` returns raw `error.message` in `500` JSON responses.

## D. Live Unauthenticated Probe Verification
Executed directly against running `course-service` (`http://127.0.0.1:4004`):
- `GET /api/courses/lessons/fake-lesson-id/stream` → **`HTTP 401`**
- `HEAD /api/courses/lessons/fake-lesson-id/stream` → **`HTTP 401`**
- `GET /api/courses/lessons/fake-lesson-id/stream` with `Range: bytes=0-100` → **`HTTP 401`**
- `GET /api/courses/lessons/fake-lesson-id/video-ticket` → **`HTTP 401`**
