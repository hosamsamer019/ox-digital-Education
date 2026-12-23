# Phase 2.6.1 — Pricing & Enrollment Authorization Remediation (`POLICY 08` / `H-4`)

- **Classification:** **`CLOSED`** (Independently Verified)

## 1. Course Pricing Authority (`POLICY 08`)
- `services/course-service/src/controllers/course.controller.ts`:
  - `createCourse`: Rejects any request containing `price` when `!isPrimaryManager` with `HTTP 403 COURSE_PRICING_PRIMARY_MANAGER_ONLY`.
  - `updateCourse`: Rejects any request containing `price` (including `price: 0` or unchanged price) when `!isPrimaryManager` with `HTTP 403 COURSE_PRICING_PRIMARY_MANAGER_ONLY`, and guards the Prisma `update` payload with `...(isPrimaryManager && data.price !== undefined && { price: data.price })`.
  - Canonical `PRIMARY_MANAGER` retains full authority to set, change, or zero out `Course.price`.

## 2. Exam & Enrollment Authorization (`H-4`)
- `services/course-service/src/controllers/exam.controller.ts`: Added authoritative `checkUserEnrollment(req.user, exam.courseId)` enforcement to both `syncAttempt` and `reportViolation` (returning `403` for unenrolled or financially blocked students).
- `services/course-service/src/controllers/course.controller.ts` (`enrollCourse`):
  - Enforces `isTeacherScopedStudentAccessAllowed` prior to free or paid self-enrollment (`403 FINANCIAL_RESTRICTED`).
  - For paid courses (`coursePrice > 0`), verifies a `COMPLETED` `Payment` exists with `Number(p.amount) >= coursePrice` (closing underpayment bypasses; returns `402 PAYMENT_REQUIRED`).
- `services/course-service/src/controllers/assessment.controller.ts` (`validateEnrollment`): Free-course auto-enrollment (`price === 0`) now enforces student academic-level eligibility (`country`/`educationLevel`/`gradeLevel`/`academicLevel`) and `isTeacherScopedStudentAccessAllowed`.
