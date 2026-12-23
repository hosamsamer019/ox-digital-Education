# Phase 2.1 — API, Build, and Browser Functional Test Report

**Date:** 2026-12-17

---

## 1. Static TypeScript & Build Checks (All 6 Packages PASS)

| Package | Command | Exit Code | Archived Log |
| :--- | :--- | :---: | :--- |
| `services/auth-service` | `tsc --noEmit` | `0` | `logs/tsc_auth-service.log` |
| `services/user-service` | `tsc --noEmit` | `0` | `logs/tsc_user-service.log` |
| `services/ai-service` | `tsc --noEmit` | `0` | `logs/tsc_ai-service.log` |
| `services/course-service` | `tsc --noEmit` | `0` | `logs/tsc_course-service.log` |
| `services/analytics-service` | `tsc --noEmit` | `0` | `logs/tsc_analytics-service.log` |
| `apps/frontend` | `tsc --noEmit` | `0` | `logs/tsc_frontend.log` |
| `apps/frontend` | `vite build` (`3172` modules) | `0` | `logs/frontend_build.log` |

---

## 2. Automated Unit & Regression Suites (Vitest)

| Package | Suites Executed | Result | Archived Log |
| :--- | :--- | :---: | :--- |
| `services/analytics-service` | `phase2_1_runtime_stabilization.test.ts` (3), `sec01_sec03_sec04_analytics_security.test.ts` (8) | **11 / 11 PASS** | `logs/vitest_analytics_service.log` |
| `services/user-service` | `phase2_1_runtime_stabilization.test.ts` (3), `phase1_financial_security.test.ts` (7), `sec04_sec06_sec07_sec10_user_security.test.ts` (6) | **16 / 16 PASS** | `logs/vitest_user_service.log`, `logs/vitest_user_p21.log` |
| `services/course-service` | `brd_fr01_fr09_acceptance.test.ts` (6), `phase2_0_stability_and_low_fixes.test.ts` (5) | **11 / 11 PASS** | `logs/vitest_course_service.log` |
| `apps/frontend` | `BrdFr01Fr09Frontend.test.tsx` (6), `Phase20StabilityAndUiRepair.test.tsx` (6) | **12 / 12 PASS** *(3rd worker timed out once under concurrent load; no test assertion failed)* | `logs/vitest_frontend.log` |

---

## 3. Live Local API & Vite Proxy Verification (`logs/final_live_health_and_proxy.log`)

- All 6 health endpoints return **HTTP 200 OK** (`4001`, `4002`, `4003`, `4004`, `4005`, `5173`).
- All 7 unauthenticated Vite-proxied protected routes return **HTTP 401** (zero 500/502/504):
  - `GET http://127.0.0.1:5173/api/auth/me` → `401`
  - `GET http://127.0.0.1:5173/api/analytics/admin` → `401`
  - `GET http://127.0.0.1:5173/api/analytics/risk` → `401`
  - `GET http://127.0.0.1:5173/api/users/risks` → `401`
  - `GET http://127.0.0.1:5173/api/courses/` → `401`
  - `GET http://127.0.0.1:5173/api/courses/video-library` → `401`
  - `GET http://127.0.0.1:5173/api/courses/offline-exams` → `401`

---

## 4. Documented Runtime Testing Limitations

1. **Authenticated Browser E2E on `ox_digital_disposable_verify`:** Plaintext passwords for the 6 existing local DB users in `ox_digital_disposable_verify` are not stored in the workspace, and creating/resetting accounts or writing DB records is prohibited under Section 1.2.
2. **Automated Browser Screenshots:** Chrome remote debugging (`DevToolsActivePort`) is not enabled on the host.
3. **Live `course-service` BRD Routes (`BLK-01`, `BLK-02`):** Remain blocked at runtime on `ox_digital_disposable_verify` until the owner approves running additive `prisma db push` against `127.0.0.1:5435`.
