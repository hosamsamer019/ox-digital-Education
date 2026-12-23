# Phase 2.2 — Regression Test Results

**Date:** 2026-12-17

---

| Check | Package / Scope | Result | Exit Code | Archived Log |
| :--- | :--- | :--- | :---: | :--- |
| TypeScript (`tsc --noEmit`) | `services/user-service` | **PASS** | `0` | `logs/tsc_user_service.log` |
| TypeScript (`tsc --noEmit`) | `apps/frontend` | **PASS** | `0` | `logs/tsc_frontend.log` |
| Production Build (`vite build`) | `apps/frontend` (`3173` modules) | **PASS** | `0` | `logs/frontend_build.log` |
| Backend Vitest | `services/user-service` (`phase2_2_avatar_security.test.ts` 8, `phase2_1_runtime_stabilization.test.ts` 3, `phase1_financial_security.test.ts` 7) | **18 / 18 PASS** | `0` | `logs/vitest_user_service.log` |
| Frontend Vitest | `apps/frontend` (`Phase22AvatarAuth.test.tsx` 2, `BrdFr01Fr09Frontend.test.tsx` 6) | **8 / 8 PASS** | `0` | `logs/vitest_frontend.log` |
| Live Authenticated Full-Stack API E2E | All 5 microservices via `http://127.0.0.1:5173/api/*` against synced `ox_digital_disposable_verify` | **19 / 19 PASS** | `0` | `logs/live_authenticated_api_e2e.log` |

**Total Automated + Live Checks Executed in Phase 2.2:** **45 / 45 PASS**, `0` failed.
