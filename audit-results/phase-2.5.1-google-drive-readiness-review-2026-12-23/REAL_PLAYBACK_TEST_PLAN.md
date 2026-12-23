# Phase 2.5.1 — Google Drive Real Playback Test Plan

This test plan governs the **separately authorized configuration & live validation phase** once the project owner provisions a Google Cloud Service Account and shares one private test video folder (`Viewer`).

---

## 1. Test Readiness Classification

| # | Test Scenario | Executable Now (Pre-Credentials)? | Requires Owner Credentials? | Expected Result |
|---|---|---|---|---|
| 1 | Service Account OAuth2 JWT-Bearer Authentication (`getDriveAccessToken`) | Unit-mocked only (`phase2_4_drive_and_classifier.test.ts` PASS) | **YES (Live)** | `POST https://oauth2.googleapis.com/token` returns `200` with `access_token` scoped strictly to `drive.readonly`. |
| 2 | Access to One Approved Private Test Video | No | **YES (Live)** | Private video inside shared folder (`Restricted`, `Viewer` for SA) is readable; unshared file returns `403`/`404`. |
| 3 | Drive File Metadata Retrieval (`fetchDriveFileMetadata`) | Unit-mocked only | **YES (Live)** | Returns `{ id, mimeType, size }` with `size > 0` and caches metadata for 5 minutes. |
| 4 | MIME Allowlist Validation (`validateDriveVideoMimeType`) | **YES (Verified in `phase2_4_2_security_remediation.test.ts`)** | Confirm live with real `.mp4` + non-video test | Valid video passes; `text/html` / `image/svg+xml` / Google Doc returns `415 DRIVE_UNSUPPORTED_MEDIA_TYPE`. |
| 5 | Authenticated `HEAD /api/courses/lessons/:id/stream` | Unit-mocked only | **YES (Live)** | Returns `200`, `Content-Type: video/mp4`, `Accept-Ranges: bytes`, `Content-Length: <size>`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, empty body. |
| 6 | Authenticated Initial `GET /api/courses/lessons/:id/stream` | Unit-mocked only | **YES (Live)** | Streams video bytes cleanly through `course-service` (`200` or `206`), zero `3xx` redirects. |
| 7 | Valid `Range: bytes=0-1048575` & Open-Ended `Range: bytes=0-` | Unit-mocked only (`phase2_4_2_security_remediation.test.ts` PASS) | **YES (Live)** | Returns `HTTP 206 Partial Content` with accurate `Content-Range: bytes 0-.../<total>` and open-ended chunks capped at `5 MB`. |
| 8 | Invalid Range (`bytes=9999999999-`, `bytes=abc`, `bytes=-`) | Unit-mocked only | **YES (Live)** | Returns `HTTP 416 Range Not Satisfiable` with `Content-Range: bytes */<total>` (or `bytes */*`). |
| 9 | Unauthorized Lesson Access Rejection (no token, API JWT, wrong `lessonId`, unenrolled, `HIDDEN`/`SCHEDULED`/`PREREQUISITE_LOCKED`) | **YES (Verified in Phases 2.3–2.4.3 + live unauth 401 probes)** | Re-verify live with credentials active | Rejected with `401`/`403` BEFORE any Drive API call is made. |
| 10 | Arbitrary Drive File ID Substitution Rejection (`?fileId=...`, `?url=...`, tampered ticket) | **YES (Verified statically & in unit tests)** | Re-verify live | Ignored/rejected (`403`); backend uses strictly DB-stored `lesson.videoUrl` / `homeworkVideoUrl` bound to ticket `lessonId`. |
| 11 | Student In-Platform Browser Playback (Chrome/Edge on `http://127.0.0.1:5173`) | No | **YES (Live)** | `<video>` inside `InPlatformVideoPlayer` loads, plays, pauses, seeks (triggers `206` requests), and updates progress cleanly without leaving the platform. |
| 12 | Browser Console & Network Inspection | No | **YES (Live)** | Zero `drive.google.com` or `googleapis.com` requests from browser; zero `3xx` redirects; zero console/page errors; only same-origin `/api/courses/lessons/:id/stream?token=...` requests. |
| 13 | Credential, Token & Raw URL Leakage Checks | **YES (Verified in Phase 2.4.3 `6/6 PASS`)** | Re-verify live | Student API responses (`getCourses`, `getCourseDetails`, `getLessons`, `getLessonDetails`) have `videoUrl: null`, `homeworkVideoUrl: null`, no `activeMedia`; stream responses/headers/errors contain zero private keys, JWT assertions, or Google OAuth tokens. |
| 14 | Upstream Failure, Permission Denied & Timeout Handling | Unit-mocked only | **YES (Live)** | Unshared file -> `404`/`502 DRIVE_PERMISSION_DENIED`; client disconnect aborts upstream cleanly; missing creds -> `503 DRIVE_API_NOT_CONFIGURED`. |

---

## 2. Pre-Test Verification Gate (Before Live Playback)

1. Confirm `127.0.0.1:5435` (`ox_digital_disposable_verify`) is running and inspect aggregate Drive lesson URL compatibility (without printing private URLs/file IDs).
2. Confirm `git status` shows zero untracked key `.json` or `.env` files.
3. Confirm `services/course-service` is bound strictly to `127.0.0.1:4004`.
