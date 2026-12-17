# Test Execution Report (Phase 1.16)

## 1. Real Browser E2E + Real PostgreSQL (`5436`) + Real Redis (`6386`) — NOT Mocked
- **Command:** `node scratch/run_p116_browser_journeys.mjs`
- **Environment:** Vite `127.0.0.1:5173`, `auth:4001`, `user:4002`, `course:4004`, `analytics:4005`, `ox-digital-p112-postgres` (`127.0.0.1:5436`, DB `ox_digital_disposable_p112`), `ox-digital-p112-redis` (`127.0.0.1:6386`), Headless Edge via Puppeteer.
- **Result:** **4 / 4 Full User Journeys PASSED (`EXIT=0`)** covering `AC-01`..`AC-08` + Desktop/Tablet/Mobile RTL (`0` overflow, `0` pageerrors).

## 2. TypeScript Static Check
- `services/course-service` (`tsc --noEmit`): **`EXIT=0`**.

## 3. Mocked Frontend Component Vitest (`NODE_ENV=test`)
- **Command:** `vitest run src/app/test/BrdFr01Fr09Frontend.test.tsx src/app/test/Phase1FinancialUiRemediation.test.tsx`
- **Result:** **2 / 2 files — 7 / 7 tests PASSED, 0 FAILED, 0 SKIPPED (`EXIT=0`)**.

## 4. Prior Phase 1.15 Backend Real-Postgres & Vitest Baseline (Preserved)
- Real-Postgres `AC-01`..`AC-08` API E2E: **8 / 8 PASSED (`EXIT=0`)**.
- `course-service` 7-suite Vitest (incl. Phase 1.13 regressions): **38 / 38 PASSED (`EXIT=0`)**.
