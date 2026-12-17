# Phase 1.18 — Implementation Changelog

## Backend Modified Files
1. `services/course-service/src/controllers/brdEducation.controller.ts` — Added `isSafeContentUrl`, `parseStrictIsoDate`, `parseStrictNumber`, `MAX_BULK_ITEMS`/`MAX_REORDER_ITEMS`/`MAX_OFFLINE_SCORE`; hardened `evaluateLessonAccessForStudent` (`deletedAt`, `Assessment.passingScore` fallback/fail-closed, `cheatingDetected: false`); atomic `$transaction` bulk homework & grades; `updateOfflineExam` `highestGrade` guard; PM->Teacher assignment (`MED-03`); teacher homework scoping (`MED-04`); safe generic 500 error responses (`LOW-02`).
2. `services/course-service/src/controllers/course.controller.ts` — Closed `CRIT-01..03` (`getCourses`, `getLessons`, `generateLessonVideoTicket`, `streamLessonVideo`, `streamLessonHls`); closed `HIGH-01..06` (`getCourseDetails`, `getLessonDetails`, `safeUrlField`, `.max(999.99)`, `prerequisiteAssessmentId` institution check on create/update, `confirmTeacherCompletion`/`getStudentVideoAnalytics` tenant isolation, `createLesson` notification suppression); closed `MED-05` (`LessonQuiz` ownership), `MED-07` (`datetime({ offset: true })`), `MED-08` (soft-delete `deleteLesson`); restored `activeMediaId`/`activeMedia` selects and post-filter `totalLessons`.
3. `services/user-service/src/controllers/user.controller.ts` — Closed `MED-06` (`deletedAt: null`, `search` preserved in `whereClause.AND`, `CENTER_STUDENT` included in `TEACHER` scope within institution).

## Frontend Modified / Created Files
4. `apps/frontend/src/app/services/brdEducation.service.ts` — Added `sanitizeSafeUrl` (`HIGH-10`), `utcIsoToCairoDatetimeLocal` & `cairoDatetimeLocalToUtcIso` (`HIGH-09`), and `search` query param on `getStudents`.
5. `apps/frontend/src/app/components/student-online/CourseDetailsPage.tsx` — Wired lesson navigation to `/student/online/lecture/${lesson.id}` (`HIGH-07`).
6. `apps/frontend/src/app/components/student-center/CourseDetailsPage.tsx` — Wired lesson navigation to `/student/center/lecture/${lesson.id}` (`HIGH-07`).
7. `apps/frontend/src/app/components/parent/ParentOfflineRecordsPage.tsx` (**NEW**) — Read-only linked-child center homework & offline exam records view (`HIGH-08`).
8. `apps/frontend/src/app/components/parent/ParentDashboard.tsx` — Mounted `/parent/offline-records` and sidebar link (`HIGH-08`).
9. `apps/frontend/src/app/components/student-shared/BrdUnifiedLecturePage.tsx` — Applied `sanitizeSafeUrl` (`HIGH-10`) and effect cancellation guard (`MED-13`).
10. `apps/frontend/src/app/components/student-shared/StudentOfflineRecordsPage.tsx` — Added effect cancellation guard (`MED-13`).
11. `apps/frontend/src/app/components/teacher/TeacherBrdContentManagerPage.tsx` — Fixed Cairo TZ conversion (`HIGH-09`), `sanitizeSafeUrl` (`HIGH-10`), `onClick={() => loadData(false)}` (`HIGH-12`), dirty/saving locks & playable `homeworkVideoUrl` preview (`MED-12`), and scrollable preview modal (`MED-14`).
12. `apps/frontend/src/app/components/teacher/TeacherCenterTrackingPage.tsx` — Added inline offline exam edit UI (`HIGH-11`), fixed `loadAll` deps (`MED-09`), fixed `allowOverwrite=false` (`MED-10`), `step="0.01"` + 2-decimal validation + `notes` input (`MED-11`), and responsive tabs (`MED-14`).

## Automated Test Files
13. `services/course-service/phase1_18_security_and_brd_closure.test.ts` (**NEW**, 9 tests)
14. `apps/frontend/src/app/test/BrdFr01Fr09Frontend.test.tsx` (expanded to 6 tests)
