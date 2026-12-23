# Phase 2.1 — Full Platform Runtime Inventory

**Date:** 2026-12-17  
**Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`

---

## 1. Backend Microservices & Proxy Wiring

| Service | Local Port | Vite Proxy Prefixes | Health Status | Runtime Notes |
| :--- | :---: | :--- | :---: | :--- |
| Auth Service | `127.0.0.1:4001` | `/api/auth` | **200 OK** | External exam login route is `POST /api/auth/external-exam` (frontend `AuthContext.loginGuest` fixed in `DEF-07`) |
| User Service | `127.0.0.1:4002` | `/api/users`, `/api/manager`, `/api/attendance`, `/api/notifications`, `/api/accounting`, `/api` | **200 OK** | Fixed `uploadProfilePicture` unbound `this` (`DEF-05`) and `getRisks` explicit `select` (`DEF-04`) |
| AI Service | `127.0.0.1:4003` | `/api/ai` | **200 OK** | `openRouterConfigured: false` (expected local offline mode); no `Course`/`Lesson` P2022 risk |
| Course Service | `127.0.0.1:4004` | `/api/courses`, `/api/homework`, `/api/exams`, `/api/questions`, `/api/assessments`, `/api/upload`, `/api/payments`, `/socket.io`, `/uploads` | **200 OK** | BRD FR-01..FR-09 & course listing routes blocked on `ox_digital_disposable_verify` until owner approves additive `prisma db push` (`BLK-01`, `BLK-02`); frontend video upload URLs fixed in `DEF-06` |
| Analytics Service | `127.0.0.1:4005` | `/api/analytics` | **200 OK** | Fixed `getAdminAnalytics` (`DEF-01`), `getTeacherAnalytics` (`DEF-02`), and `getRiskAnalytics` (`DEF-03`) to use explicit `select` |
| Frontend (Vite) | `127.0.0.1:5173` | Loopback SPA + API proxy | **200 OK** | `lang="ar" dir="rtl"`, production `vite build` passes |

---

## 2. Frontend API Surface Verification Summary

- Verified all `/api/*` prefixes in `apps/frontend/src/app/services/api.ts` against `apps/frontend/vite.config.ts` and backend route mounts:
  - Fixed `/api/upload/*` mismatch (`DEF-06`: added `uploadApi` with auth interceptor and updated `course.service.ts`).
  - Fixed `/api/auth/external-exam` mismatch + guest session persistence (`DEF-07`: updated `AuthContext.tsx`).
  - Audited `useCallback` / `useEffect` hooks across `apps/frontend/src/app/components/`: zero active infinite render loops.
  - Noted unused legacy wrappers in `apps/frontend/src/app/services/ai.service.ts` (not called by active UI components; documented in `ADDITIONAL_DEFECTS_REGISTER.md` as Low).
