# Phase 1.18 — Medium Findings Remediation (MED-01..MED-16)

| ID | Status | Remediation Summary |
|---|---|---|
| **MED-01** | **CLOSED** | Added `parseStrictNumber` and `parseStrictIsoDate` in `brdEducation.controller.ts`, rejecting `null`/`""`/`false` scores and `null`/empty dates. |
| **MED-02** | **CLOSED** | `recordCenterHomework` and `recordOfflineExamGrades` pre-validate all entries (capped at `MAX_BULK_ITEMS = 500`), reject atomically (`400`) on any error, and execute all upserts in `db.$transaction(...)`. |
| **MED-03** | **CLOSED** | `createOfflineExam` assigns the institution's `TEACHER` when called by Primary Manager; `listOfflineExams`/`updateOfflineExam`/`recordOfflineExamGrades` scope to `institutionId` in single-teacher mode. |
| **MED-04** | **CLOSED** | `getStudentOfflineRecords` scopes homework records to `{ lesson: { course: { teacherId } } }` for non-PM `TEACHER`. |
| **MED-05** | **CLOSED** | `updateLesson` verifies every supplied `q.id` belongs to `lessonId === id` (`403` otherwise). |
| **MED-06** | **CLOSED** | `user.controller.ts` `getUsers` enforces `deletedAt: null`, preserves `search` in `whereClause.AND`, and includes `CENTER_STUDENT` in `TEACHER` scope within `authoritativeInstitutionId`. |
| **MED-07** | **CLOSED** | `lessonCreateSchema` & `lessonUpdateSchema` use `z.string().datetime({ offset: true })` so Cairo `+02:00`/`+03:00` offsets are accepted. |
| **MED-08** | **CLOSED** | `deleteLesson` soft-deletes (`deletedAt: new Date(), isPublished: false`) instead of hard-deleting, preserving `CenterHomeworkRecord` history. |
| **MED-09** | **CLOSED** | `TeacherCenterTrackingPage.tsx` uses refs (`selectedLessonIdRef`/`selectedExamIdRef`) so `loadAll` has empty deps and never reloads on dropdown change. |
| **MED-10** | **CLOSED** | When `allowHwOverwrite` / `allowGradeOverwrite` is unchecked, only new/unrecorded entries are submitted. |
| **MED-11** | **CLOSED** | Updated inputs to `step="0.01"` with 2-decimal validation (`47.25` verified live), added `notes` input, reset `examDate` to `todayIso`, and added `search` param to `getStudents`. |
| **MED-12** | **CLOSED** | Added dirty/saving locks for lesson reorder and publish toggle, course-filtered prerequisite dropdown, and playable/clickable `homeworkVideoUrl` in FR-06 preview modal. |
| **MED-13** | **CLOSED** | Added `cancelled` cleanup guards in `BrdUnifiedLecturePage.tsx`, `StudentOfflineRecordsPage.tsx`, and `TeacherCenterTrackingPage.tsx`. |
| **MED-14** | **CLOSED** | Added `max-h-[90vh] overflow-y-auto` on preview modal, `flex-wrap overflow-x-auto` on tracking tabs, and archived **8 actual PNG screenshots** across `1280x800`, `768x1024`, and `390x844` with `0px` horizontal overflow. |
| **MED-15** | **CLOSED** | Expanded `BrdFr01Fr09Frontend.test.tsx` from 3 to 6 tests covering Cairo DST conversion, `sanitizeSafeUrl`, `LESSON_HIDDEN`, and inline offline exam edit (`10/10` frontend Vitest PASS). |
| **MED-16** | **CLOSED** | Archived raw E2E logs (`logs/p118_live_e2e.log`, `logs/p118_live_e2e_results.json`) and 8 screenshots covering Teacher, Online Student (Course->Lecture), Center Student, Parent read-only, Primary Manager, and Accountant denial (`9/9` PASS). |
