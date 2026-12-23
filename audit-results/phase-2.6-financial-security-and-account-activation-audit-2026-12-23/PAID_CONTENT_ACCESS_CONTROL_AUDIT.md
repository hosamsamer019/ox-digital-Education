# Phase 2.6 — Paid Content Access Control Audit

End-to-end trace of financial status, account state, and enrollment enforcement across all student-accessible content surfaces.

---

## 1. Access Enforcement Matrix by Content Surface

| Surface | Endpoint / Channel | Financial Status Enforced? | Enrollment Enforced? | Verified Bypass / Defect |
|---|---|---|---|---|
| **Auth Middleware (`course-service`)** | All `/api/courses/*`, `/api/homework/*`, `/api/exams/*`, `/api/assessments/*` (`course-service/src/middlewares/auth.middleware.ts:219-250`) | **BROKEN (`C-1`)** | N/A (controller-level) | Only checks `User.financialAccessStatus` when `teacherLinks.length === 0`. If `StudentTeacher.accessStatus === 'ACTIVE'`, `User.financialAccessStatus = 'RESTRICTED' \| 'LOCKED'` is **completely bypassed**. |
| **Auth Middleware (`ai-service`)** | All AI endpoints (`ai-service/src/middlewares/auth.middleware.ts:34-70`) | **BROKEN (`C-1`)** | N/A | Same precedence inversion as `course-service`. |
| **Course Listing** | `GET /api/courses` (`course.controller.ts:199-205, 252-336`) | Middleware only (`C-1`) | Yes (`enrollments.some`) | No per-teacher financial filter (`C-3-List`: `MEDIUM` in 1-teacher scope, `HIGH` in multi-teacher). |
| **Course Details** | `GET /api/courses/:id` (`course.controller.ts:1006-1148`) | Via `checkUserEnrollment` -> `isTeacherScopedStudentAccessAllowed` (`C-1`) | Yes | Subject to `C-1` precedence inversion. |
| **Course Enrollment** | `POST /api/courses/:id/enroll` (`course.controller.ts:460-537`) | Middleware only (`C-1`) | Self-enroll | Paid courses check `Payment.status = 'COMPLETED'` without verifying `Payment.amount >= course.price` (`H-4`); free courses skip `isTeacherScopedStudentAccessAllowed`. |
| **Lessons List & Details** | `GET /api/courses/lessons`, `GET /api/courses/lessons/:id` | List: middleware only; Details: `checkUserEnrollment` (`C-1`) | Yes | Subject to `C-1` precedence inversion; video URLs properly sanitized (Phase 2.4.3), `pdfUrl` still returned for `AVAILABLE` lessons. |
| **Video Ticket, Stream & HLS** | `/lessons/:id/video-ticket`, `/stream`, `/hls/*` (`course.controller.ts:2241-2977`) | `checkUserEnrollment` (`C-1`) | Yes + `evaluateLessonAccessForStudent` | Subject to `C-1`; 4-hour ticket TTL; `.ts` HLS segments carry `Cache-Control: private, max-age=86400, immutable` (`line 2929`, `M-2`). |
| **Homework & Exams** | `GET /api/homework`, `GET /api/exams`, `POST /api/exams/:id/{sync,violation}` | List: middleware only; `syncAttempt`/`reportViolation`: **NO enrollment check (`H-4`)** | Missing on `syncAttempt`/`reportViolation` | `exam.controller.ts:754-846` omits `checkUserEnrollment`. |
| **Assessments** | `assessment.controller.ts:82-109, 249-263` | `getAllAssessments` checks `isTeacherScopedStudentAccessAllowed` (`C-1`) | **Auto-enrolls** on `price === 0` (`H-4`) | `validateEnrollment` silently auto-enrolls into any free course without checking academic level eligibility. |
| **Socket.IO Real-Time Events** | `course-service/src/socketAuth.ts:45-108` | **NONE (`C-3-Socket` — HIGH)** | Joins all enrolled `course:${courseId}` rooms | Performs **zero** `financialAccessStatus` or `StudentTeacher.accessStatus` check; even globally `LOCKED`/`RESTRICTED` students receive live `lesson_created`, `homework_assigned` (with questions), and `exam_updated` (with questions). |

---

## 2. Synthetic Student Access Outcome Matrix (Verified From Source)

| Student State | Can Access Paid Content Today? | Root Cause |
|---|---|---|
| Newly created student (unpaid initial month) | **YES** | Starts `ACTIVE` on both `User` and `StudentTeacher` (`C-2`). |
| Restricted via Institutional Accounting (`User.financialAccessStatus = 'RESTRICTED'`), linked to Teacher | **YES (FULL ACCESS)** | `C-1` precedence inversion in `enrollment.ts` and `auth.middleware.ts`. |
| Globally `LOCKED` or `RESTRICTED` | **YES (Socket.IO real-time events + cached HLS `.ts`)** | `C-3-Socket` (`socketAuth.ts` skips financial check) + `M-2` (24h HLS segment cache). |
| Paid 1 of 3 overdue months (BRD) | **YES (FULL ACCESS)** | `brdSubscription.service.ts:930` unconditionally sets `StudentTeacher.accessStatus = 'ACTIVE'`. |
| Payment entered by Accountant, not reconciled or PM-approved | **YES (FULL ACCESS)** | `C-2` unilateral activation on payment entry. |
| Online course payment refunded/charged back | **YES (PERMANENT ACCESS)** | `C-4` webhooks ignore `REFUNDED`/`VOIDED` and never revoke `CourseEnrollment`. |
| Stale API JWT after account deletion | **NO (blocked `404`/`401`)** | `verifyAuthoritativeAccountState` queries DB live (mitigates `M-2` missing `revokeAllUserSessions`). |
