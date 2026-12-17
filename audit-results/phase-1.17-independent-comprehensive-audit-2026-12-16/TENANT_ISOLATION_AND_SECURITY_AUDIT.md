# Phase 1.17 — Tenant Isolation & Security Audit

## 1. Tenant / Institution Isolation Results

### New BRD Endpoints (`brdEducation.controller.ts`) — **MOSTLY PASS (with minor gaps)**
- Every endpoint derives `institutionId` exclusively from server-side `getAuthorizedInstitutionId(req)` and fails closed (`403`) when missing.
- `reorderCourses`, `reorderLessons`, `getVideoLibrary`, `toggleLessonPublish`, `previewLesson`, `getUnifiedLesson`, `recordCenterHomeworkBulk`, `listCenterHomework`, `createOfflineExam`, `listOfflineExams`, `updateOfflineExam`, `recordOfflineExamGrades`, and `getStudentOfflineRecords` all verify target entities belong to `institutionId`.
- **Gaps identified:**
  - `updateLesson` (`course.controller.ts:1311`) does **not** verify that `prerequisiteAssessmentId` belongs to the course's `institutionId` (**HIGH-04**).
  - `createLesson` (`course.controller.ts:1205`) passes `institutionId: course.institutionId || undefined` — if `null`, Prisma omits the filter (**HIGH-04**).
  - `getStudentOfflineRecords` (`brdEducation.controller.ts:707-718`) preserves institution isolation but omits teacher-level scoping (**MEDIUM-04**).

### Existing Course-Service Endpoints (`course.controller.ts`) — **FAIL (Cross-Tenant IDORs Found)**
- **HIGH-05a:** `POST /api/courses/lessons/:id/teacher-complete` (`confirmTeacherCompletion`, lines `572-611`) never checks `institutionId` or course ownership on `lessonId` or `studentId` (cross-tenant write IDOR).
- **HIGH-05b:** `GET /api/courses/students/:studentId/analytics/video` (`getStudentVideoAnalytics`, lines `613-646`) queries `db.videoProgress.findMany({ where: { studentId } })` with zero `institutionId` or `teacherId` filter (cross-tenant read IDOR + `videoUrl` leak).
- **MEDIUM-05:** `updateLesson` (`course.controller.ts:1350-1360`) updates `LessonQuiz` by client-supplied `q.id` without verifying `q.lessonId === id`.

## 2. Authentication & Session Security
- All new BRD routes in `course.routes.ts:55-68` sit behind `verifyToken` (Redis-backed revocation & active-account checks from Phases 1.8–1.10 remain intact) and explicit `checkRole(...)` middleware.
- No sensitive tokens are exposed in new frontend components.

## 3. Input & Application Security
- **HIGH-02 & HIGH-10 (XSS / Open Redirect via URL Schemes):** Backend `course.controller.ts:88-91, 108-111` accepts `javascript:`/`data:` URLs on `videoUrl`, `homeworkVideoUrl`, `fileUrl`, `pdfUrl`; `streamLessonVideo:2042` calls `res.redirect(lesson.videoUrl)`; frontend `BrdUnifiedLecturePage.tsx:161,185,202` and `TeacherBrdContentManagerPage.tsx:592` render them directly in `<a href={...}>`.
- **MEDIUM-02 & LOW-01 (Resource Exhaustion):** Unbounded arrays in `recordCenterHomeworkBulk`, `recordOfflineExamGrades`, `reorderCourses`, and `reorderLessons`.
- **LOW-02 (Error Leakage):** Raw `err.message` returned in 500 JSON responses across `brdEducation.controller.ts`.
