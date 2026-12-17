# Phase 1.18 — FR-01 Through FR-09 Implementation Matrix

| Req | Requirement | Verdict | Verified Evidence |
|---|---|---|---|
| **FR-01** | Numeric Course & Lecture Ordering | **PASS** | `PUT /reorder` & `PUT /:courseId/lessons/reorder` with unique/bounded validation; `GET /api/courses` embedded lessons ordered deterministically; dirty/saving locks in UI. |
| **FR-02** | Unified Lecture (Explanation + Homework Video + PDF) | **PASS** | `CourseDetailsPage` (online & center) clicks directly into `/student/*/lecture/:lessonId` (`BROWSER-J3` PASS); all 3 components rendered with sanitized URLs. |
| **FR-03** | Course-Grouped Video Library | **PASS** | `GET /api/courses/video-library` + `TeacherBrdContentManagerPage.tsx` (`tsc` = `0`, `vite build` = `0`, `BROWSER-J1` PASS). |
| **FR-04** | Manual Publish / Hide Toggle | **PASS** | Immediate backend enforcement across ALL new and legacy course/lesson/ticket/stream/HLS endpoints (`CRIT-01..03` closed). |
| **FR-05** | Scheduled Publishing (`Africa/Cairo`) | **PASS** | Server UTC comparison, `Africa/Cairo` DST-safe round-trip in frontend (`HIGH-09` Vitest PASS), Cairo ISO offset accepted (`MED-07`), zero leaked URLs (`LIVE-SEC-CRIT01..03`, `BROWSER-J3`). |
| **FR-06** | Authorized Admin / Teacher Preview | **PASS** | `GET /lessons/:id/preview` (`checkRole(['teacher', 'admin'])` requiring `isPrimaryManager`); playable/clickable `homeworkVideoUrl`, sanitized PDF link, scrollable modal (`BROWSER-J1` + screenshot). |
| **FR-07** | Prerequisite Exam Gating | **PASS** | Enforced across all endpoints (`CRIT-01..03`), `Assessment.passingScore` fallback + fail-closed (`HIGH-04`), `cheatingDetected: false`, institution ownership validated on create & update (`BROWSER-J3` PASS). |
| **FR-08** | Center Homework Tracking | **PASS** | All 3 statuses (`COMPLETED`/`INCOMPLETE`/`MISSING`), atomic bulk save (`MED-02`), `allowOverwrite=false` fixed (`MED-10`), `CENTER_STUDENT` visible in Teacher search (`MED-06`), Parent read-only view (`BROWSER-J2`, `BROWSER-J4` PASS), soft-delete preserves history (`MED-08`). |
| **FR-09** | Offline Center Paper Exams & Grades | **PASS** | Create, list, inline edit (`HIGH-11`), `maxScore >= existing grades` (`HIGH-03`), `Decimal(6,2)` `47.25` verified live (`BROWSER-J2`), Parent & Student read-only visibility (`BROWSER-J4` PASS). |
