# Phase 2.3 — Google Drive Integration Status

**Date:** 2026-12-17  
**Status:** **`IN-PLATFORM PLAYER IMPLEMENTATION: PARTIAL — GOOGLE DRIVE SERVER-SIDE ACCESS BLOCKED`**

---

## Exact Findings

1. **No Server-Side Google Drive API Credentials Configured:** Neither `.env` nor `services/course-service/.env` contains `GOOGLE_DRIVE_*`, `GOOGLE_SERVICE_ACCOUNT_JSON`, or OAuth service credentials, and `googleapis` / `google-auth-library` are not installed.
2. **Why Student Drive Playback Cannot Use Unauthenticated Web Embeds:** Google Drive's `/preview` iframe violates CSP (`frame-ancestors https://drive.google.com`) and fails with `videoplayback` `403 (Forbidden)` on private/quota-limited files; it has been removed from `BrdUnifiedLecturePage.tsx`.
3. **Owner Action Required to Play Private Google Drive Videos In-Platform (Choose One):**
   - **Option A (Recommended — Zero External Drive Dependency):** Upload course/lesson videos to the platform's own local/private storage (`/uploads/...` or configured private R2 bucket), which already streams natively through `GET/HEAD /api/courses/lessons/:id/stream` with full `206` byte-range seeking and `Cache-Control: private, no-store`.
   - **Option B (Authorized Google Drive API):** Provision a Google Cloud Service Account with read-only `https://www.googleapis.com/auth/drive.readonly` scope, share the target Drive folder with that service account email, install `googleapis`, and configure the credentials in `services/course-service/.env` so `streamLessonVideo` can forward authorized `alt=media` byte-range requests.
