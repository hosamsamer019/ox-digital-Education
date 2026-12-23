# Phase 2.3 — Current Video Architecture and Root-Cause Report

**Date:** 2026-12-17  
**Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`

---

## 1. Root Cause of Reported Browser Failures

1. **Google Drive CSP Errors (`frame-ancestors https://drive.google.com`):**
   - `apps/frontend/src/app/components/student-shared/BrdUnifiedLecturePage.tsx` (lines 7–14, 160–214) embedded Google Drive's web viewer directly via `<iframe src="https://drive.google.com/file/d/${id}/preview">` and fell back to `<a target="_blank">` external-watch links.
   - Google Drive's `/preview` iframe loads `https://ogs.google.com/` and `https://accounts.google.com/`, triggering the reported browser CSP `frame-ancestors` errors.
2. **Google Drive `videoplayback` `403 (Forbidden)` / `net::ERR_ABORTED 403`:**
   - Inside the Drive `/preview` iframe, unauthenticated browser requests to `https://*.c.drive.google.com/videoplayback?...` fail with HTTP `403` whenever Drive files are private, session-gated, or quota-throttled.
3. **Additional Console Messages Classified:**
   - `Download the React DevTools...` → Informational dev notice (not a defect).
   - `Connected to Real-Time Socket.IO Server` → Healthy authenticated Socket.IO connection (not an error).
   - `powerPreference option is currently ignored when calling requestAdapter() on Windows` → Chromium/Windows WebGPU warning (environment-level).
   - `Permissions policy violation: unload is not allowed` → Triggered inside Google Drive's embedded iframe scripts; eliminated for student lecture playback by removing Drive iframes.

## 2. Server-Side Google Drive API Configuration Audit (Read-Only)

- Inspected environment variable keys (never values) in `.env` and `services/course-service/.env`: **zero** `GOOGLE_DRIVE_*`, `GOOGLE_SERVICE_ACCOUNT*`, `R2_*`, or `S3_*` credentials are configured, and `googleapis` / `google-auth-library` are not installed.
- Existing `streamLessonVideo` only supported unauthenticated Google Drive web scraping (`getDriveDirectSession`) or `res.redirect(lesson.videoUrl)` (off-platform redirect!), lacked `HEAD` support, lacked native local-file byte-range streaming (`206`/`416`), lacked `variant=homework`, and sent `Cache-Control: public, max-age=3600`.
