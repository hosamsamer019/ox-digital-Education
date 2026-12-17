# Security & Regression Validation Report (BRD FR-01..FR-09)

## 1. Link Security & Anti-Leakage Verification
- **Hidden Lessons (`FR-04`):** `evaluateLessonAccessForStudent` returns `visible: false, sanitizedLesson: null`. Direct `GET /api/courses/lessons/:id` returns `403 LESSON_HIDDEN` with zero `videoUrl`/`homeworkVideoUrl`/`pdfUrl`. Socket.IO `lesson_created` is suppressed for hidden lessons.
- **Scheduled Lessons (`FR-05`):** Before authoritative server-side `scheduledPublishAt`, both `getCourseDetails` and `getLessonDetails` strip `videoUrl`, `homeworkVideoUrl`, and `pdfUrl` to `null` (verified live on real PostgreSQL: zero occurrences of `TOP_SECRET` in full HTTP response body). Socket.IO `lesson_created` omits URLs for scheduled lessons. Client device clock is never consulted.
- **Exam-Gated Lessons (`FR-07`):** Before achieving `score >= prerequisitePassingScore` on `prerequisiteAssessmentId`, direct `GET /api/courses/lessons/:id` returns `403 PREREQUISITE_EXAM_REQUIRED` with zero protected URLs (verified live on real PostgreSQL).

## 2. Authorization, Role & Scope Boundaries
- **Admin/Teacher Preview (`FR-06`):** Narrowly scoped `GET /api/courses/lessons/:id/preview` enforces `checkRole(['teacher', 'admin'])`, institution match, canonical Primary Manager or course-owning Teacher check, and emits structured audit log `[FR-06 PREVIEW]`. Verified live: Student (`403`) and Parent (`403`) strictly denied; normal student enrollment/exam middleware remains 100% intact.
- **Offline Center Homework & Exams (`FR-08`, `FR-09`):** Write endpoints restricted to Teacher/Primary Manager within same institution; students may view ONLY their own records (other student `403`); parents may view ONLY linked children's records read-only (`200`). No `ASSISTANT` role introduced.
- **Single-Branch / Single-Teacher Scope:** No multi-branch creation, inter-branch transfer, or multi-teacher creation workflows added.
- **Phase 1.13 Non-Regression:** All 6 pre-existing `course-service` security & payment Vitest suites (`32/32` tests) continued passing with `EXIT=0` after BRD implementation.
