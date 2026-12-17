# Test Execution Report (BRD FR-01..FR-09 & Phase 1.13 Regressions)

## 1. Static & Schema Verification
- **`npx prisma generate --schema=packages/database/prisma/schema.prisma`:** `EXIT=0` (Prisma Client v5.22.0 regenerated cleanly).
- **`npx prisma db push --schema=p115_brd.prisma --skip-generate` (strictly to `127.0.0.1:5436/ox_digital_disposable_p112`):** `EXIT=0` (`pre_brd_schema_push.sql` and `post_brd_schema_push.sql` backups preserved in `backups/`).
- **`services/course-service` `tsc --noEmit`:** `EXIT=0`.

## 2. Real Local Infrastructure Live E2E (`AC-01`..`AC-08` — NOT Mocked)
- **Environment:** Dedicated disposable PostgreSQL 15 (`ox-digital-p112-postgres` on `127.0.0.1:5436`, DB `ox_digital_disposable_p112`) + Redis 7 (`ox-digital-p112-redis` on `127.0.0.1:6386`) + 5 live services (`4001/4002/4004/4005/5173`).
- **Command:** `node scratch/run_brd_ac01_ac08_live_e2e.mjs`
- **Result:** **8 / 8 PASSED, 0 FAILED, 0 SKIPPED (`EXIT=0`)** — **FULLY VERIFIED against Real PostgreSQL & Prisma Client**:
  - `AC-01`: PASS | `AC-02`: PASS | `AC-03`: PASS | `AC-04`: PASS | `AC-05`: PASS | `AC-06`: PASS | `AC-07`: PASS | `AC-08`: PASS.

## 3. Mock-Based Behavioral Vitest Suites (`DISABLE_REDIS=true`, `NODE_ENV=test`)
- **Command:** `vitest run brd_fr01_fr09_acceptance.test.ts sec02_sec03_sec04_sec05_sec07_course_security.test.ts phase1_8_security_remediation.test.ts phase1_10_security_closure.test.ts phase1_12_payment_and_enrollment_fixes.test.ts phase1_teacher_scoped_access.test.ts phase1_assessment_access.test.ts`
- **Result:** **7 / 7 test files — 38 / 38 tests PASSED, 0 FAILED, 0 SKIPPED (`EXIT=0`)**:
  - `brd_fr01_fr09_acceptance.test.ts`: **6 / 6 PASS** (NEW)
  - `sec02_sec03_sec04_sec05_sec07_course_security.test.ts`: **10 / 10 PASS**
  - `phase1_8_security_remediation.test.ts`: **6 / 6 PASS**
  - `phase1_12_payment_and_enrollment_fixes.test.ts`: **5 / 5 PASS**
  - `phase1_teacher_scoped_access.test.ts`: **5 / 5 PASS**
  - `phase1_10_security_closure.test.ts`: **3 / 3 PASS**
  - `phase1_assessment_access.test.ts`: **3 / 3 PASS**

## 4. Not Tested / Frontend Limitation
- Dedicated React frontend UI screens for the newly added BRD endpoints (drag-and-drop reorder UI, categorized video library admin page, schedule datepicker, preview modal, and offline homework/exam bulk entry forms) were not authored in this pass and are transparently marked **NOT TESTED (Pending Frontend UI Wiring)**.
