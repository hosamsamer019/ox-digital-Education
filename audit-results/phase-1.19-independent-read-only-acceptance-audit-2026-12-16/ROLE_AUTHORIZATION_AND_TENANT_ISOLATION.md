# Phase 1.19 — Role Authorization & Tenant Isolation Audit

**Independent Verdict:** **PASS**

- **Role Allowlists Verified:**
  - `PRIMARY_MANAGER` (`isPrimaryManager === true`): Authorized for institution-scoped BRD management, previews, courses, lessons, and offline exams.
  - Non-PM `ADMIN` (`isPrimaryManager !== true`): Explicitly denied `403` on BRD endpoints AND on `GET /api/courses`, `GET /api/courses/lessons`, `GET /api/courses/:id`, `GET /api/courses/lessons/:id`.
  - `TEACHER`: Restricted to own courses/lessons and institution `CENTER_STUDENT` / enrolled / linked students within `authoritativeInstitutionId`.
  - `STUDENT` (`ONLINE_STUDENT` / `CENTER_STUDENT`): Restricted to own enrolled published/unlocked lessons and own offline records.
  - `PARENT`: Strictly read-only, linked-child scoped (`parentId === req.user.userId`, same `institutionId`) on `/parent/offline-records` and `GET /api/courses/offline-exams/student/:childId`. Denied `403` on course/lesson list/detail and all write endpoints.
  - `ACCOUNTANT`: Denied `403` on all BRD and course/lesson read/write endpoints; redirected to `/unauthorized` in browser (`BROWSER-J5`).
- **Tenant Isolation Verified:**
  - `confirmTeacherCompletion` and `getStudentVideoAnalytics` enforce `authoritativeInstitutionId` and ownership (`course.controller.ts:610-747`).
  - `prerequisiteAssessmentId` institution ownership validated in both `createLesson` and `updateLesson`.
  - `LessonQuiz` updates verify `existingQuizIdSet.has(q.id)` (`403` on foreign quiz ID).
- **Single-Branch / Single-Teacher / No-Assistant Scope:** Confirmed intact across Prisma schema, backend routes, and frontend UI.
