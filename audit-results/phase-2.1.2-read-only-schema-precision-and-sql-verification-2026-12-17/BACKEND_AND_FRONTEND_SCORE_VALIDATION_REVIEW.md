# Phase 2.1.2 — Backend and Frontend Score Validation Review

**Date:** 2026-12-17  
**Verdict:** **`APPLICATION SCORE CONSISTENCY: PASS`**

---

## 1. Backend Validation (`services/course-service/src/controllers/brdEducation.controller.ts`)

- **`createOfflineExam` (L612–639):** Parses `maxScore` strictly (`parseStrictNumber`), enforces `0 < maxScore <= MAX_OFFLINE_SCORE (9999.99)`, verifies at most 2 decimal places (`Math.abs(scaled - Math.round(scaled))`), and persists `(Math.round(scaled) / 100).toFixed(2)`.
- **`updateOfflineExam` (L701–724):** Enforces the same `0 < maxScore <= 9999.99` and 2-decimal rules, AND queries the highest existing `OfflineCenterExamGrade.obtainedScore` to reject reducing `maxScore` below any recorded student score (`400 MAX_SCORE_BELOW_EXISTING_GRADE`).
- **`recordOfflineExamGrades` (L737–806):** Validates `0 <= obtainedScore <= maxScore` in exact integer hundredths (`Math.round(Number(exam.maxScore) * 100)`), rejecting negative scores, `null`, `NaN`, >2 decimal places, and scores exceeding `maxScore`.

## 2. Frontend Validation (`apps/frontend/src/app/components/teacher/TeacherCenterTrackingPage.tsx`)

- **Create & Edit Exam Forms (L188–207, L238–262, L514–518, L622–625):** `max="9999.99"`, `step="0.01"`, validates `0 < maxNum <= 9999.99`, `isValidTwoDecimal(maxNum)`, and checks `highestRecorded` on edit.
- **Grade Entry Table (L280–293, L670–673):** `max={selectedExam.maxScore}`, `step="0.01"`, validates `0 <= num <= maxScore` and `isValidTwoDecimal(num)`.
- **Student/Parent Display (`StudentOfflineRecordsPage.tsx:107`):** Renders `{g.obtainedScore} / {g.exam?.maxScore}` directly.

## 3. Automated Boundary Test Coverage

- `services/course-service/phase1_18_security_and_brd_closure.test.ts:184-214`: Covers `maxScore: 10000` (overflow rejected), `maxScore: 40` below recorded `47.50` (rejected), `null` score, `null` `examDate`.
- `apps/frontend/src/app/test/BrdFr01Fr09Frontend.test.tsx`: Covers negative and `> maxScore` rejection in `TeacherCenterTrackingPage`.
