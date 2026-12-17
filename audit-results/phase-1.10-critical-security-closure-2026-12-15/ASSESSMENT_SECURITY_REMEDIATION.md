# Phase 1.10 — Workstream B: Assessment & Exam Security Remediation (`SEC-02`)

**Classification:** **`INDEPENDENTLY VERIFIED`**  
**Phase 2A Schema Work Required?** **No**

---

## 1. Remediations Implemented (`services/course-service/src/controllers/assessment.controller.ts`)
1. **Strict Post-Expiry Submission Rejection Without Transaction Rollback (`L585-720`):**
   - When `attempt.expiresAt && now >= attempt.expiresAt`, atomically marks `STARTED`/`IN_PROGRESS` attempts as `TIME_EXPIRED` and returns sentinel `{ __assessmentExpired: true }` so the `TIME_EXPIRED` status **commits** cleanly instead of rolling back on throw, then responds with **`403 { code: 'ASSESSMENT_EXPIRED' }`** without grading late `finalAnswers`.
   - Enforces `closeAt` strictly (`403 ASSESSMENT_CLOSED`).
2. **Atomic Conditional Submission & Save Guard (`L540-565, L665-715`):**
   - `submitAssessment` uses conditional `updateMany({ where: { id: attempt.id, status: { in: ['STARTED', 'IN_PROGRESS'] } } })`, preventing concurrent submissions from double-grading (`[200, 403]`).
   - `saveAnswers` uses conditional `updateMany({ where: { id: attempt.id, status: { in: ['STARTED', 'IN_PROGRESS'] } } })`, closing the adversarial race where a late `saveAnswers` could revert `GRADED` back to `IN_PROGRESS`.
3. **Eliminated Unsanitized `assessment` Response Leak (`L595-605, L675-715` — Adversarial Critical Fix):**
   - Both the idempotent already-finished return and the `updateMany` return now strip `attempt.assessment` (`const { assessment: _stripped, ...safeAttempt } = attempt`), guaranteeing `submitAssessment` NEVER leaks answer keys (`correct`, `correctAnswer`, `solutionSteps`), `examAccessCode`, or `allowedIps`.
4. **Live Controller-Level Institution Check on `submitAssessment` (`L587-595, L628-633`):**
   - Included `course: { select: { institutionId: true } }` and `teacher: { select: { institutionId: true } }` in `submitAssessment`'s `findUnique` so the controller-level institution guard is active.
5. **Pre-Publication Institution Ownership Check in `startAssessment` (`L370-405`):**
   - Verifies `assessmentInstId === callerInstitutionId` **before** checking `course.status !== 'PUBLISHED' || course.deletedAt !== null`, returning `403 CROSS_INSTITUTION_DENIED` without disclosing course publication state.
6. **`lessonId` Course & Institution Validation in `createAssessment` (`L1070-1085`):**
   - Verifies optional `lessonId` belongs to the exact `courseId` and `callerInstitutionId` (`403` otherwise).
7. **Safe Student Projections (`L250-260, L300-312`) & `validateEnrollment` Fail-Closed (`L65-85`):**
   - `getAllAssessments` and `getAssessment` explicitly strip `examAccessCode`, `allowedIps`, and answer keys for non-staff callers. `validateEnrollment` fails closed (`MISSING_COURSE_CONTEXT`) if `!courseId`. `getAssessmentReview` guards `isExternalAttempt && Boolean(req.user?.externalSessionId)`.

## 2. Test Evidence
- `services/course-service/phase1_10_security_closure.test.ts`: Verifies expired submission (`403 ASSESSMENT_EXPIRED`, `TIME_EXPIRED` without score), concurrent `Promise.all` submissions (`[200, 403]` + `winner.body.assessment === undefined`), `startAssessment` `CROSS_INSTITUTION_DENIED` before publication check, `createAssessment` cross-course `lessonId` denial (`403`), and stripped `examAccessCode`/`allowedIps`/`correctAnswer` on `getAllAssessments` and `getAssessment`.
