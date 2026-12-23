# Phase 2.1.2 — Score Field Consistency Matrix

**Date:** 2026-12-17  
**Authoritative Contract:** `Decimal(6,2)` (`0.00` to `9999.99`, max 2 decimal places) for `OfflineCenterExam.maxScore` and `OfflineCenterExamGrade.obtainedScore`; `Decimal(5,2)` (`0.00` to `999.99`) for `Lesson.prerequisitePassingScore`.

---

| Layer | Field | Current Definition | Required Definition | Status |
| :--- | :--- | :--- | :--- | :---: |
| **Prisma** | `OfflineCenterExam.maxScore` | `Decimal @db.Decimal(6, 2)` (`schema.prisma:1941`) | `Decimal(6,2)` | **PASS** |
| **Prisma** | `OfflineCenterExamGrade.obtainedScore` | `Decimal @db.Decimal(6, 2)` (`schema.prisma:1956`) | `Decimal(6,2)` | **PASS** |
| **Prisma** | `Lesson.prerequisitePassingScore` | `Decimal? @db.Decimal(5, 2)` (`schema.prisma:323`) | `Decimal(5,2)` (`0..999.99`) | **PASS** |
| **Backend** | Validation (`brdEducation.controller.ts:612-618,701-724,750-772`) | `MAX_OFFLINE_SCORE = 9999.99`, strict number parse, exact hundredths (`* 100`), `0 < maxScore <= 9999.99`, `0 <= obtainedScore <= maxScore`, rejects lowering `maxScore` below highest recorded grade | `Decimal(6,2)` + `highestGrade` guard | **PASS** |
| **Backend** | Persistence (`brdEducation.controller.ts:639,724,806`) | Formats exact 2-decimal string `(Math.round(scaled) / 100).toFixed(2)` for Prisma `Decimal(6,2)` | Exact 2-decimal persistence | **PASS** |
| **Frontend** | Input limits (`TeacherCenterTrackingPage.tsx:194,244,287,514,622,670`) | `max="9999.99"`, `step="0.01"`, `isValidTwoDecimal(num)`, `max={selectedExam.maxScore}`, client-side `highestRecorded` check | `0..9999.99` (`step="0.01"`) | **PASS** |
| **Tests** | Boundary coverage (`phase1_18_security_and_brd_closure.test.ts:184-214`, `BrdFr01Fr09Frontend.test.tsx`) | Tests `maxScore: 10000` overflow, `maxScore < existingGrade`, negative scores, `> maxScore`, `null` scores, and `47.25` round-trip | Boundary + precision coverage | **PASS** |
