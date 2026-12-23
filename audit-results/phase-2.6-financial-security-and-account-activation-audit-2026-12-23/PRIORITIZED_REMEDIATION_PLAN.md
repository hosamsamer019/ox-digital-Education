# Phase 2.6 — Prioritized Remediation Plan (Planning Only — Not Implemented)

**Implementation is NOT performed in Phase 2.6.** All items below require explicit owner approval and resolution of open business rules (`UNRESOLVED_BUSINESS_RULES.md`) before execution.

---

## Tier 0 — Critical Security & Financial Governance Blockers (Fix Before Release)

1. **Unify Financial Access Precedence (`C-1`):**
   - Update `course-service/src/utils/enrollment.ts:19-50`, `course-service/src/middlewares/auth.middleware.ts:219-250`, and `ai-service/src/middlewares/auth.middleware.ts:34-70` to enforce `LOCKED > RESTRICTED > GRACE_PERIOD > ACTIVE` identically to `brdSubscription.controller.ts:255-291` — account-level `User.financialAccessStatus` (`LOCKED`/`RESTRICTED`) must **always** override `StudentTeacher.accessStatus = 'ACTIVE'`.
   - Enforce the same check in `course-service/src/socketAuth.ts:45-108` (`C-3-Socket`) so `LOCKED`/`RESTRICTED` students cannot join `course:${courseId}` rooms.
2. **Enforce Separation of Duties & Activation Approval Gate (`C-2`, `H-1`):**
   - Separate payment recording (`ACCOUNTANT` -> `PENDING_APPROVAL` / `RECORDED`) from final student account activation approval (`PRIMARY_MANAGER` only), OR implement the owner-approved reconciliation/approval workflow once Business Rules #2–#5 are ratified.
   - Fix BRD multi-month arrears unlock (`brdSubscription.service.ts:927-931`) so `StudentTeacher.accessStatus` only becomes `ACTIVE` when **all** overdue `StudentMonthlySubscription` rows are settled.
   - Fix reversal SoD (`accounting.routes.ts:59-60`, `collections.controller.ts:655-870`): `ACCOUNTANT` requests reversal, canonical `PRIMARY_MANAGER` approves/rejects (never vice versa), with transactional over-reversal guards.
   - Make `CashboxReconciliation` immutable once submitted (or require `PRIMARY_MANAGER` approval + `FinancialAuditEvent` for any adjustment).
3. **Fix Refunds, Reversals & BRD Cancellation (`C-4`):**
   - Handle `REFUNDED`/`VOIDED` in `payment.controller.ts:294-302` and `charge.refunded`/`charge.dispute.created` in `stripe.webhook.ts` to mark `Payment.status = 'REFUNDED'`, revoke `CourseEnrollment`, and log an audit event.
   - Replace the deadlocked `409` in `brdSubscription.controller.ts:1652-1660` with an audited dual-control reversal flow that re-evaluates and re-locks `StudentTeacher.accessStatus`.
4. **Close Transaction, Idempotency & Constraint Races (`H-2`):**
   - Move `financialIdempotencyRecord` check and insert **inside** `db.$transaction` in `collections.controller.ts`.
   - Add `idempotencyKey` and row-level locking to `brdSubscription.service.ts:recordSubscriptionPayment`.
   - Write `FinancialAuditEvent` atomically inside the same DB transaction for `createCollection`, `reconcileCashbox`, `grantManagerException`, `evaluateStudentFinancialAccess`, and `runBrdDailyLockEvaluation`.
   - Add PostgreSQL advisory lock to `brdDailyLock.scheduler.ts` and `@unique` constraint to `Payment.providerOrderId` (requires separately approved migration).

## Tier 1 — High Security & Access Hardening

5. **Eliminate Hardcoded Passwords (`H-3`):** Replace `'Student@123456'` / `'Parent@123456'` in `brdSubscription.service.ts` with CSPRNG temporary passwords + `mustChangePassword: true`.
6. **Close Remaining Access & Enrollment Gaps (`H-4`, `M-1..M-5`):**
   - Add `checkUserEnrollment` to `exam.controller.ts:syncAttempt` and `reportViolation`.
   - Verify `Payment.amount >= course.price` in `course.controller.ts:enrollCourse` and remove unvalidated academic-level bypass in `assessment.controller.ts:93-106`.
   - Extend `MonthlyFeeAccessControlService` to cover `ONLINE_STUDENT` (if approved) and fail closed when `MonthlyFeePolicy` is unconfigured.
   - Call `revokeAllUserSessions()` on `deleteUser`/`bulkDeleteUsers`; reduce HLS `.ts` `Cache-Control` `max-age` from `86400` to `300`; fix `getMyFinancialAccessStatus` for `LOCKED`; standardize Cairo timezone via `getCairoDateInfo()`.

## Tier 2 — Course Cover Image & Curriculum UX Plan (Separate Scope)

7. **End-to-End Course Cover Image (`UX-P0`):** Add nullable `coverImageUrl String?` to `Course` (approved migration), validated upload/preset selector with live `16:9` preview in Teacher & Admin modals, and a shared `<CourseCoverImage>` component with `aspect-[16/9]`, `onError` recovery, and institutional fallback (removing hardcoded Unsplash URLs).
8. **Student Enrollment, Locked Lessons & RTL Polish (`UX-P0..P2`):** Replace `window.alert()` on `402` with Arabic branch-payment guidance modal + `/subscriptions` CTA; disable locked lesson clicks and show Cairo publish time / prerequisite exam details; add onboarding guidance on `/login`; fix light-mode `text-slate-200` contrast bug, `dir={isRtl ? 'rtl' : 'ltr'}`, and raw HTML entities.
