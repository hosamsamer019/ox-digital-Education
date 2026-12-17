# Phase 1.9 — Workstream C: Assessment Tenant Isolation Audit (`SEC-02`)

**Classification:** **`PARTIALLY VERIFIED`** *(Explicitly reconciled between Workstream C primary audit `INDEPENDENTLY VERIFIED` and Section 12 Adversarial Review findings below)*

---

## 1. Independently Verified Controls
- **Router Middleware:** `assessment.routes.ts:8,12-18` mounts `tenantContextMiddleware({ requireTenant: true })` on all registered-user endpoints and `requireTenantForRegisteredUsers` on external/guest-capable routes. `exam.routes.ts:20-21` and `homework.routes.ts:20-21` enforce `verifyToken` + `tenantContextMiddleware({ requireTenant: true })`.
- **Query-String External/Guest Spoofing Closed:** `course-service/src/middlewares/auth.middleware.ts:131-164` checks pathname segments ONLY (never query strings), and `validateEnrollment` (`assessment.controller.ts:57-65`) requires `scopedTokenAssessmentId === assessmentId`.
- **Registered-User CRUD, Results, Reviews & Mirrored Legacy Routes:**
  - `getAllAssessments`, `getAssessment`, `getAssessmentReview`, `getAssessmentResults`, `getStudentAssessments`, `getParentChildAssessments`, `createAssessment`, `updateAssessment`, `deleteAssessment`, `getExternalResults`, `getAllExternalAttempts` all enforce authoritative `callerInstitutionId` and `isCanonicalPrimaryManager`.
  - Legacy `exam.controller.ts` & `homework.controller.ts` enforce institution scoping, server-side grading (`homework.controller.ts:712`), answer-key sanitization, and tenant-scoped Socket.IO broadcasts (`exam_created`, `exam_updated`, `homework_assigned`, `emitHomeworkSubmissionNotification`).

## 2. Remaining Gaps Identified by Independent & Adversarial Review
| Severity | Location | Finding |
|---|---|---|
| **HIGH (Academic Integrity)** | `services/course-service/src/controllers/assessment.controller.ts:606-674` | In `submitAssessment`, when `now >= attempt.expiresAt`, line 615 sets `status = 'TIME_EXPIRED'`, **but execution continues to lines 619-674**, accepting `req.body.finalAnswers`, grading them, and persisting the full `score`/`percentage` (as long as `assessment.closeAt` is null or within 2 minutes). |
| **HIGH (Defense-in-Depth)** | `services/course-service/src/controllers/assessment.controller.ts:69-85, 133-135, 372-401, 482-546, 551-694, 1169-1276` | `enforceAssessmentTeacherFinancialAccess` (`L133-135`) returns `next()` immediately for non-student roles; `startAssessment` (`L381`) checks `course.status !== 'PUBLISHED'` *before* verifying institution ownership (leaking course status); `validateEnrollment` (`L71,77,83`) returns `null` if `!courseId` (currently mitigated because `Assessment.courseId` is non-nullable in Prisma schema); `saveAnswers`/`submitAssessment`/`reportAssessmentViolation` rely on existing attempt ownership rather than explicit controller-level institution checks. |
| **MEDIUM** | `services/course-service/src/controllers/assessment.controller.ts:340-368, 489-498, 559-605` | External student attempts do not re-check `allowExternalStudents`, `status === 'PUBLISHED'`, `openAt`, or `closeAt` after JWT issuance. |
| **MEDIUM** | `services/course-service/src/controllers/assessment.controller.ts:1012-1049` | `createAssessment` verifies `courseId` belongs to `callerInstitutionId`, but does not verify that optional `lessonId` belongs to `courseId`. |
| **LOW** | `services/course-service/src/controllers/assessment.controller.ts:255, 304, 213-245, 774-775` | `getAllAssessments`/`getAssessment` do not strip `examAccessCode`/`allowedIps` for students (unlike `exam.controller.ts`); `getAllAssessments` does not filter students by `course.enrollments`; `getAssessmentReview:774` should guard `isExternalAttempt && Boolean(req.user?.externalSessionId)` to avoid `undefined === undefined`. |
