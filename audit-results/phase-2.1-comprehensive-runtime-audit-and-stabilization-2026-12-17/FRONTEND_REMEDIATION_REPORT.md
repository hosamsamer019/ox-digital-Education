# Phase 2.1 — Frontend Remediation Report

**Date:** 2026-12-17

---

## 1. `apps/frontend/src/app/services/api.ts` & `course.service.ts` (`DEF-06`)

- **Defect:** `courseService.requestUploadUrl`, `completeUpload`, and `getUploadStatus` called `courseApi` (`/api/courses/upload/*`), returning HTTP 404 because `course-service` mounts upload routes at `/api/upload` (`services/course-service/src/index.ts:53`, proxied at `apps/frontend/vite.config.ts:85`).
- **Fix:**
  - Added `UPLOAD_URL = env.VITE_UPLOAD_API_URL || '/api/upload'` and `export const uploadApi = axios.create({ baseURL: UPLOAD_URL })` in `api.ts`.
  - Registered `uploadApi` in the shared auth bearer-token & 401 refresh interceptor list.
  - Updated `requestUploadUrl`, `completeUpload`, and `getUploadStatus` in `course.service.ts` to call `uploadApi.post('/request-url', data)`, `uploadApi.post(\`/${uploadId}/complete\`)`, and `uploadApi.get(\`/${uploadId}/status\`)` while keeping `getUploads()` on `courseApi.get('/uploads')`.

## 2. `apps/frontend/src/app/contexts/AuthContext.tsx` (`DEF-07` + Adversarial `H-01`)

- **Defect:** `loginGuest` called `POST /api/auth/guest-login` (HTTP 404) instead of `POST /api/auth/external-exam` (`services/auth-service/src/routes/auth.routes.ts:35`), failed to persist `token` / `edu-user`, did not set `success: true` expected by `ExternalExamPage.tsx:99`, and dropped `code`/`openAt`/`closeAt` on error responses.
- **Fix:**
  - Updated endpoint to `authApi.post('/external-exam', { name, phone, code })`.
  - Persisted `token` to `localStorage` and `guestUser` to both React state (`setUser`) and `localStorage` (`edu-user`).
  - Returned `{ success: Boolean(token && assessmentId), ...res.data }` (fail-closed) and preserved `code`, `openAt`, and `closeAt` in the error object.
