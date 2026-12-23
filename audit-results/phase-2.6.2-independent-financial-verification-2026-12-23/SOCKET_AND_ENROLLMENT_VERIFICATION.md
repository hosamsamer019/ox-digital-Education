# Phase 2.6.2 — Socket.IO & Enrollment Verification

## 1. Socket.IO Real-Time Financial Enforcement (`C-3`) — **`VERIFIED CLOSED`**
- **Handshake (`services/course-service/src/socketAuth.ts:14-150`):**
  - Rejects video tickets, guests, external students, blocklisted/revoked tokens, deleted accounts, and `mustChangePassword: true`.
  - For `CENTER_STUDENT`, `ONLINE_STUDENT`, and `STUDENT`: loads all `StudentTeacher` links and calls `resolveAuthoritativeFinancialAccess` **globally** (`L101-115`) and **per enrolled course** (`L122-135`) before joining `course:<id>`.
  - Non-student roles (`PRIMARY_MANAGER`, `TEACHER`, `PARENT`) retain scoped room access unchanged.
- **Long-Lived Socket Recheck & Cleanup (`services/course-service/src/index.ts:79-105`, `socketAuth.ts:160-192`):**
  - `recheckSocketFinancialAccess` fails closed on any error (`socket.disconnect(true)`).
  - Actively wired on every incoming socket packet (`socket.use`, `L85-91`) and a 60-second `unref()`ed `setInterval` (`L94-99`), cleanly cleared via `clearInterval(recheckTimer)` on `disconnect` (`L101-104`).

## 2. Exam & Enrollment Authorization (`H-4`) — **`VERIFIED CLOSED`**
- `services/course-service/src/controllers/exam.controller.ts:763-766, 819-822`: Both `syncAttempt` and `reportViolation` verify `checkUserEnrollment(req.user, exam.courseId)` (`403` when unenrolled or financially blocked).
- `services/course-service/src/controllers/course.controller.ts:498-536` (`enrollCourse`): Enforces `isTeacherScopedStudentAccessAllowed` before self-enrollment; for paid courses (`coursePrice > 0`), verifies an authoritative `COMPLETED` `Payment` with `Number(p.amount) >= coursePrice` (`402 PAYMENT_REQUIRED`); preserves valid free-course enrollment (`coursePrice === 0`).
- `services/course-service/src/controllers/assessment.controller.ts:108-157`: Free-course auto-enrollment enforces student academic-level eligibility and `isTeacherScopedStudentAccessAllowed`.
