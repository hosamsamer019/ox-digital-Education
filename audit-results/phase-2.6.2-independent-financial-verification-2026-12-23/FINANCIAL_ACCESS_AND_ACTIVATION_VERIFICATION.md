# Phase 2.6.2 — Financial Access & Activation Verification

## 1. Access Precedence (`packages/shared/src/financialAccess.ts:50-134`)
- Verified strict precedence: `LOCKED > RESTRICTED > GRACE_PERIOD > ACTIVE`.
- Verified `User.financialAccessStatus` (`LOCKED` or `RESTRICTED`) is checked **before** `teacherLinks` (`L72-77`), making override by `StudentTeacher.accessStatus = 'ACTIVE'` impossible in any service using the canonical resolver.
- Verified fail-closed behavior on `null`, empty string, or unrecognized statuses (`L62-69`, `L93-103`).
- Verified call sites: `course-service/src/middlewares/auth.middleware.ts:218-240`, `course-service/src/utils/enrollment.ts:17-24`, `course-service/src/socketAuth.ts:101-136, 160-192`, `ai-service/src/middlewares/auth.middleware.ts:29-37, 112-128`, `user-service/src/controllers/brdSubscription.controller.ts:256-296`.
- **Gap Found:** `services/analytics-service/src/middlewares/auth.middleware.ts:17-98` does not call `resolveAuthoritativeFinancialAccess`, leaving `/api/analytics/student/*` accessible to `LOCKED`/`RESTRICTED` students.

## 2. Student Activation & Initial State
- **Verified:**
  - `POST /api/users` (`user.controller.ts:567`) sets `financialAccessStatus: 'LOCKED'` for `CENTER_STUDENT`.
  - `POST /api/teacher/students` (`brdSubscription.service.ts:77-78, 117, 138`) sets both `User.financialAccessStatus` and `StudentTeacher.accessStatus` to `'LOCKED'` for `CENTER_STUDENT`, while keeping `ONLINE_STUDENT` `ACTIVE`.
  - Accountant `createCollection` (`collections.controller.ts:313, 506-517`) defers obligation allocation and skips reactivation; `reconcileCashbox` never activates students.
  - Only canonical `PRIMARY_MANAGER` can call `approveCollection` or `approveSubscriptionPayment`, both enforcing anti-self-approval.
- **Gaps Found:**
  1. `enrollWithAdditionalTeacher` (`brdSubscription.service.ts:322-340`) & `transferStudentTeacher` (`:444-462`) hardcode `accessStatus: 'ACTIVE'` on the new `StudentTeacher` link.
  2. `MonthlyFeeAccessControlService` (`monthlyFeeAccessControl.service.ts:206-228`) fails open (`RESTRICTED -> ACTIVE`) if `MonthlyFeePolicy` is unconfigured/disabled, and returns early for `LOCKED` students so `approveCollection` cannot activate them if no policy row exists.
  3. Frontend `ProtectedRoute.tsx:23`, `AuthContext.tsx:43`, `FinancialRestrictedPage.tsx:31`, and `accessControl.controller.ts:444, 502` check `=== 'RESTRICTED'` only and omit `'LOCKED'`.
