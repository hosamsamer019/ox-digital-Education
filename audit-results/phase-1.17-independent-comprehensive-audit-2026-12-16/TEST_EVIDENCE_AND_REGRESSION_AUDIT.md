# Phase 1.17 — Test Evidence & Regression Audit

## 1. Test Classification Matrix (Verified vs Unverified)

| Test Suite / Check | Classification | Verification Status in Phase 1.17 | Actual Coverage & Gaps |
|---|---|---|---|
| `services/course-service` `tsc --noEmit` | Static Analysis | **VERIFIED PASS (`EXIT=0`)** | Re-run read-only in Phase 1.17 (`--incremental false`). |
| `apps/frontend` `tsc --noEmit` | Static Analysis | **VERIFIED FAIL (`EXIT=2`)** | Never run in Phase 1.16! Re-run read-only in Phase 1.17 caught `TS2322` in `TeacherBrdContentManagerPage.tsx(226,13)` (**HIGH-12**). |
| `apps/frontend` `vite build` | Production Build | **NOT VERIFIED** | Never executed in Phase 1.16; not executed in read-only Phase 1.17 to avoid writing `dist/`. |
| `apps/frontend/src/app/test/BrdFr01Fr09Frontend.test.tsx` | **Mocked UI (Vitest/jsdom)** | Source-audited (3 tests; Phase 1.16 reported `3/3 PASS`) | **MEDIUM-15:** 100% mocked (`vi.mock`). Misses course/lesson reorder, edit modal/scheduled time, bulk homework save, exam create/edit, `LESSON_HIDDEN` UI, Parent view. |
| `apps/frontend/src/app/test/Phase1FinancialUiRemediation.test.tsx` | **Mocked UI (Vitest/jsdom)** | Phase 1.16 reported `4/4 PASS` | Preserves financial UI regression checks. |
| Phase 1.16 Browser E2E (`scratch/run_p116_browser_journeys.mjs`) | Real Browser E2E (claimed) | **PARTIALLY VERIFIED (Report Only — MEDIUM-16)** | Script & raw logs/screenshots not archived in `audit-results/phase-1.16-.../`. Missed: Parent journey, Admin/PM journey, Accountant denial, course-level reorder, offline exam edit, CourseDetails->Lecture navigation (masked **HIGH-07**), FR-05 auto-publish release, FR-07 fail->retake->pass unlock. |
| Phase 1.15 `course-service` 7 Vitest suites (`38/38`) & real-Postgres API E2E (`AC-01..AC-08`) | Unit + Real DB Integration | Prior-phase reported PASS | Did **not** test legacy `GET /api/courses`, `GET /api/courses/lessons`, `GET /api/courses/:id` (non-student roles), or `video-ticket`/`stream`/`hls` for FR-04/FR-05/FR-07 leakage (**CRITICAL-01..03, HIGH-01**). |
| Phase 1.13 Regression Suites (`32/32`) | Prior-phase Regression | Prior-phase reported PASS | Not re-executed after Phase 1.16 backend edits (`listOfflineExams`, `updateOfflineExam`). |

## 2. AC-01 Through AC-08 Evidence Verdict

| AC | Claimed in Phase 1.16 | Phase 1.17 Independent Evidence Verdict |
|---|---|---|
| **AC-01** | PASS | **PARTIAL** — Lesson reorder tested in browser; course reorder not tested in browser; `GET /api/courses` embedded lessons omit `orderBy`. |
| **AC-02** | PASS | **FAIL** — Reached only via direct URL; students cannot navigate from `CourseDetailsPage` (**HIGH-07**). |
| **AC-03** | PASS | **PARTIAL** — Library works, but `TeacherBrdContentManagerPage.tsx` fails `tsc --noEmit` (**HIGH-12**). |
| **AC-04** | PASS | **FAIL** — Hidden/scheduled URLs leak via `GET /api/courses`, `GET /api/courses/lessons`, `video-ticket`/`stream`/`hls`, and push notifications (**CRITICAL-01..03, HIGH-06**); Cairo time corrupted in edit UI (**HIGH-09**). |
| **AC-05** | PASS | **FAIL** — Manual hide does not block legacy `course.controller.ts` list/streaming endpoints (**CRITICAL-01..03**). |
| **AC-06** | PASS | **PARTIAL** — Backend preview auth passes, but modal renders `homeworkVideoUrl` as plain text and lacks mobile scroll (**MEDIUM-12, MEDIUM-14**). |
| **AC-07** | PASS | **FAIL** — Bypassed by legacy endpoints (**CRITICAL-01..03**); `prerequisitePassingScore = null` defaults to `0` (**HIGH-04**); fail->retake->pass not verified in browser. |
| **AC-08** | PASS | **FAIL** — Parent UI unwired (**HIGH-08**), offline exam edit UI missing (**HIGH-11**), `updateOfflineExam` allows `maxScore < existing grades` (**HIGH-03**), `allowOverwrite=false` broken (**MEDIUM-10**), `GET /api/users/` hides un-enrolled center students (**MEDIUM-06**). |
