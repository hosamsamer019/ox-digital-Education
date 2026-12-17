# Phase 1.19 — Remaining Low Findings & Documented Limitations

## 1. Remaining Low Findings (4 — Non-Blocking, Safe to Defer)

| ID | File / Location | Technical Description | Impact | Blocks Acceptance |
|---|---|---|---|---|
| **LOW-03** | `apps/frontend/src/app/components/student-online/StudentOnlineDashboard.tsx:24-35,69` | `/student/online/offline-records` route is mounted, but no sidebar menu link exists in `baseMenuItems`. | Minor navigation omission for online students who also take offline center exams; center students and parents have sidebar links. | NO |
| **LOW-04** | `services/course-service/src/controllers/course.controller.ts:1486-1532` | In `updateLesson`, scalar lesson fields are written before the `MED-05` quiz ownership check rejects foreign `quiz.id` with `403`. | Cross-lesson quiz tampering is still blocked (`403`), but scalar lesson edits in the same request are not rolled back. | NO |
| **LOW-05** | `services/course-service/src/controllers/course.controller.ts:751-795` | `getLessons` filters `lesson.deletedAt: null` but omits `course: { deletedAt: null }`. | Soft-deleted parent courses' lessons could appear if lessons were not also soft-deleted. | NO |
| **LOW-06** | `student-online/CourseDetailsPage.tsx:55`, `student-center/CourseDetailsPage.tsx:55`, `course.controller.ts:1085` | `CourseDetailsPage` hardcodes `locked: false` on lesson cards (clicking still lands on `BrdUnifiedLecturePage` which enforces the server-side lock with zero URL leakage); `getCourseDetails` leaves Prisma `_count.lessons` alongside corrected `totalLessons`. | Minor UI indicator/metadata polish only; zero security or URL leakage impact. | NO |

## 2. Documented Evidence / E2E Limitations (Basis for `ACCEPTED WITH LIMITATIONS`)
1. Stale `logs/course_tsc.log` and missing `logs/frontend_tsc.log` / `logs/user_tsc.log` in Phase 1.18 `logs/` (independently resolved by Phase 1.19 read-only `tsc --noEmit` verification returning `EXIT=0` on all 3 packages).
2. `run_p118_full_e2e.mjs` not archived inside `audit-results/`; direct `CENTER_STUDENT` browser login, Parent sidebar click, course reorder UI, and Cairo schedule modal click were not directly exercised in Phase 1.18's browser runner.
