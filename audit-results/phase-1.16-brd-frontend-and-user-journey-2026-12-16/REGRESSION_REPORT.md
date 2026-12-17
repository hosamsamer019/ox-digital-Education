# Regression Report (Phase 1.16)

| Suite / Check | Layer | Result | Notes |
|---|---|---|---|
| `services/course-service` `tsc --noEmit` | Static TypeScript | **PASS (`EXIT=0`)** | Verified after `listOfflineExams` & `updateOfflineExam` additions |
| `apps/frontend` `BrdFr01Fr09Frontend.test.tsx` | Mocked Frontend Vitest (jsdom) | **PASS (3 / 3)** | Tests FR-01..FR-09 components, validation, and zero URL leakage |
| `apps/frontend` `Phase1FinancialUiRemediation.test.tsx` | Mocked Frontend Vitest (jsdom) | **PASS (4 / 4)** | Zero regression on existing financial UI safeguards |
| Phase 1.15 `course-service` 7-suite Vitest (incl. Phase 1.13 32/32 + BRD 6/6) | Mocked Backend Vitest | **PASS (38 / 38)** | Verified in Phase 1.15; only additive `GET/PUT /offline-exams` added in Phase 1.16 (`TSC_COURSE=0`) |
| Live Browser Journeys A–E (`run_p116_browser_journeys.mjs`) | Real Browser + Real Postgres (`5436`) + Real Redis (`6386`) | **PASS (4 / 4, `EXIT=0`)** | Covers all 8 Acceptance Criteria `AC-01`..`AC-08` + RTL + RBAC |
