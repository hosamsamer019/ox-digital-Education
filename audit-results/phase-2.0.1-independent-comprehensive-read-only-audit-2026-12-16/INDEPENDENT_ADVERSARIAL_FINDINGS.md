# Phase 2.0.1 — Independent Adversarial Findings

## Medium Limitations (2 — Non-Security, Basis for `ACCEPTED WITH LIMITATIONS`)
1. **`ADV-201-M1` (`NF-06` — `RiskDetectionPage.tsx:222-237`):** Both `"رسالة"` and `"ولي الأمر"` execute contextless `navigate('/admin/students')` without passing student ID/filter, landing on `StudentsPage.tsx` (generic user CRUD table with no messaging or parent-contact workflow). Only `"الملف"` opens a student-specific Risk Profile modal.
2. **`ADV-201-M2` (`LOW-06` — `course.controller.ts:245-247,281-291`):** While `getCourseDetails` aligns `_count.lessons` with post-filter `totalLessons`, `getCourses` still returns unfiltered Prisma `c._count.lessons` alongside corrected `totalLessons`/`lessonsCount`.

## Low Observations (3 — Non-Blocking)
3. **`ADV-201-L1` (`RiskDetectionPage.tsx:23-33`):** `fetchRiskData` catches API errors via `console.error` only, masking backend failures as `"لا توجد حالات خطر مسجلة"`.
4. **`ADV-201-L2` (`ChatbotManagementPage.tsx:11-21,75-92`):** No visible error alert on `aiService.getAnalytics()` failure, and no empty-state text when `conversations.length === 0`.
5. **`ADV-201-L3` (`Phase20StabilityAndUiRepair.test.tsx:113-123`):** `NF-09` (`TeacherExamsPage`) verified by code inspection and substring test rather than rendering/clicking the results tab.
