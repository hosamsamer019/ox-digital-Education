# Phase 2.2 — Course API 500 Root Cause and Remediation

**Date:** 2026-12-17  
**Verdict:** **`COURSE API: PASS`**

---

## Root Cause
`GET /api/courses/`, `GET /api/courses/?page=1&limit=10&includeArchived=true`, `GET /api/courses/video-library`, `GET /api/courses/offline-exams`, and `GET /api/courses/center-homework` failed with HTTP 500 (`P2022`/`P2021`) because `ox_digital_disposable_verify` (`127.0.0.1:5435`) lacked the 7 BRD columns and 3 BRD tables defined in `packages/database/prisma/schema.prisma`.

## Live Authenticated Post-Sync Verification (`logs/live_authenticated_api_e2e.log`)

All endpoints verified live through `http://127.0.0.1:5173` Vite proxy → `course-service:4004` → `ox_digital_disposable_verify`:
- `ADMIN  GET /api/courses/?page=1&limit=10&includeArchived=true` → **`200 OK`**
- `ADMIN  GET /api/courses/` → **`200 OK`**
- `TEACH  GET /api/courses/` → **`200 OK`**
- `STUD   GET /api/courses/` → **`200 OK`**
- `ADMIN  GET /api/courses/video-library` → **`200 OK`**
- `TEACH  GET /api/courses/video-library` → **`200 OK`**
- `STUD   GET /api/courses/video-library` → **`403 Forbidden`** (role restriction preserved)
- `ADMIN  GET /api/courses/offline-exams` → **`200 OK`**
- `TEACH  GET /api/courses/offline-exams` → **`200 OK`**
- `PARENT GET /api/courses/offline-exams` → **`403 Forbidden`** (role restriction preserved)
- `TEACH  GET /api/courses/center-homework` → **`200 OK`**
