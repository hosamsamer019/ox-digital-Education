# Phase 2.1 — BRD FR-01 through FR-09 Regression Report

**Date:** 2026-12-17

---

## 1. Source-Code & Automated Test Status

- Zero modifications were made to `brdEducation.controller.ts`, `course.controller.ts`, or BRD FR-01..FR-09 frontend pages.
- `services/course-service`:
  - `brd_fr01_fr09_acceptance.test.ts`: **6 / 6 PASS**
  - `phase2_0_stability_and_low_fixes.test.ts`: **5 / 5 PASS**
  - `tsc --noEmit`: **EXIT=0**
- `apps/frontend`:
  - `BrdFr01Fr09Frontend.test.tsx`: **6 / 6 PASS**

## 2. Runtime Blocker on Local `ox_digital_disposable_verify` (`127.0.0.1:5435`)

- While BRD FR-01..FR-09 source code and unit tests pass cleanly, live runtime endpoints (`GET /api/courses/`, `GET /api/courses/video-library`, `GET /api/courses/offline-exams`, `/api/courses/center-homework`) return HTTP 500 against `ox_digital_disposable_verify` (`5435`) solely because that database is missing the 3 BRD tables (`OfflineCenterExam`, `OfflineCenterExamGrade`, `CenterHomeworkRecord`) and 7 BRD columns (`Course.order` + 6 `Lesson.*` columns) (`BLK-01`, `BLK-02`).
- Resolving this runtime blocker requires separate owner approval to run an additive, non-destructive `prisma db push` against `ox_digital_disposable_verify`.
