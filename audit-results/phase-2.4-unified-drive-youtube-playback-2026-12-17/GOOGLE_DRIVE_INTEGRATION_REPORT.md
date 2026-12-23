# Phase 2.4 — Google Drive Integration Report

**Date:** 2026-12-17  
**Implemented Adapter:** `services/course-service/src/services/googleDriveStream.service.ts` (wired into `services/course-service/src/controllers/course.controller.ts:streamLessonVideo`)

---

## 1. Server-Side Adapter Capabilities

- Uses official Google OAuth2 Service Account RS256 JWT assertion (`node:crypto`) → `https://oauth2.googleapis.com/token` (least-privilege scope `https://www.googleapis.com/auth/drive.readonly`) and official Google Drive API v3 (`https://www.googleapis.com/drive/v3/files/{fileId}?fields=id,mimeType,size` & `?alt=media`).
- Supports `HEAD` metadata lookup, full `GET`, `206 Partial Content` byte-range forwarding, `416 Range Not Satisfiable`, 15s `AbortController` timeout, client-disconnect stream cancellation, automatic 401 token refresh, and `Cache-Control: private, no-store`.
- **Fail-Closed Without Credentials:** Returns `503 DRIVE_API_NOT_CONFIGURED` with a clear Arabic message when credentials are absent (never scrapes public links, never exposes credentials, never redirects to Google Drive).

## 2. Current Credential Status: **BLOCKED (Missing Owner Configuration)**

Verified via read-only env key audit: `0` Google Drive credential keys exist in `.env` or `services/course-service/.env`.

### Exact Owner Configuration Required to Enable Real Private Drive Streaming
1. In Google Cloud Console, enable **Google Drive API**.
2. Create a **Service Account** (least-privilege scope: `https://www.googleapis.com/auth/drive.readonly`).
3. Share the private Drive video folder/files (Viewer / read-only) with the Service Account's `client_email`.
4. Add **one** of the following to `services/course-service/.env` (never commit `.env`):
   - `GOOGLE_DRIVE_SERVICE_ACCOUNT_FILE=<absolute-path-to-key.json>` (or `GOOGLE_APPLICATION_CREDENTIALS`), OR
   - `GOOGLE_DRIVE_CLIENT_EMAIL=<service-account@project.iam.gserviceaccount.com>` and `GOOGLE_DRIVE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"`, OR
   - `GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON=<minified-json>`.
5. Restart `course-service` (`127.0.0.1:4004`).

Real Google Drive playback is **explicitly marked BLOCKED** until these credentials are provided and verified end-to-end.
