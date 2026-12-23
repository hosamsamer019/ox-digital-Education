# Phase 2.6 — Student Account Lifecycle Audit

Complete source-verified trace of student account creation, initial status, activation, financial restriction/lock, suspension/deletion, and enrollment transitions.

---

## 1. Schema Reality (`packages/database/prisma/schema.prisma`)

- `User` (`schema.prisma:117-240`) has **no** `isActive`, **no** `emailVerified`, **no** `tokenVersion`, and **no** `PENDING_ACTIVATION` or `SUSPENDED` account status column.
- Account availability is governed only by:
  - `deletedAt: DateTime?` (`schema.prisma:129`)
  - `mustChangePassword: Boolean @default(false)` (`schema.prisma:128`)
  - `financialAccessStatus: FinancialAccessStatus @default(ACTIVE)` (`schema.prisma:194`, enum `ACTIVE | GRACE_PERIOD | LOCKED | RESTRICTED` at `schema.prisma:1621-1626`)
- Per-teacher link status is tracked separately on `StudentTeacher.accessStatus: FinancialAccessStatus @default(ACTIVE)` (`schema.prisma:1717`) + `exceptionActiveUntil: DateTime?`.

---

## 2. State Transition & Permitted Actor Matrix

| Stage | Endpoint / Job | Permitted Actor(s) | Exact Source Location | Actual State Transition |
|---|---|---|---|---|
| **Public Self-Registration** | `POST /api/auth/register` | None (Disabled) | `services/auth-service/src/controllers/auth.controller.ts:48-52` | Returns `403`. Frontend `/register` silently redirects to `/login` (`App.tsx:68`). |
| **Staff User Creation** | `POST /api/users` | `PRIMARY_MANAGER`, `TEACHER`, `ACCOUNTANT` (scoped) | `services/user-service/src/controllers/user.controller.ts:370-581` | Creates student immediately with `financialAccessStatus = ACTIVE`, `mustChangePassword = false`. |
| **Teacher Student Provisioning (BRD)** | `POST /api/teacher/students` | `TEACHER` (or PM) | `services/user-service/src/controllers/brdSubscription.controller.ts:580-624`, `brdSubscription.service.ts:28-203` | Creates student with `User.financialAccessStatus = ACTIVE` AND `StudentTeacher.accessStatus = ACTIVE` (`line 126`) even though initial `StudentMonthlySubscription` is `UNPAID` (`line 156`). Defaults password to hardcoded `'Student@123456'` (`line 66`) without `mustChangePassword: true` (**H-3**). |
| **Email Verification / Pending Activation** | None | N/A | N/A | Does not exist. Students are immediately `ACTIVE` upon creation. |
| **Accountant Payment Entry (BRD)** | `POST /api/accountant/payments` | `ACCOUNTANT` | `brdSubscription.routes.ts:170-174`, `brdSubscription.service.ts:723-974` | Creates `CONFIRMED` `SubscriptionPayment` and **unconditionally sets `StudentTeacher.accessStatus = 'ACTIVE'`** (`line 930`), with zero reconciliation or manager approval (**C-2**). |
| **Accountant Payment Entry (Institutional)** | `POST /api/accounting/collections` | `ACCOUNTANT`, `PRIMARY_MANAGER` | `accounting.routes.ts:56`, `collections.controller.ts:25-470` | Creates `COLLECTED` `Collection` and immediately triggers `MonthlyFeeAccessControlService.evaluateStudentFinancialAccess()` (`lines 451-456`), reactivating `User.financialAccessStatus = 'ACTIVE'` without reconciliation or manager approval (**C-2**). |
| **Manager Exception Activation** | `POST /api/manager/students/:studentId/exception-activation` | `PRIMARY_MANAGER` only | `brdSubscription.routes.ts:137-141`, `brdSubscription.service.ts:1060-1108` | Sets `StudentTeacher.accessStatus = 'ACTIVE'` until end of month (non-atomic audit write, **H-2**; server local timezone, **M-5**). |
| **Automated Restriction (Institutional)** | `monthlyFeeRestriction.scheduler.ts` | System cron / `PRIMARY_MANAGER` manual trigger | `monthlyFeeRestriction.scheduler.ts:24-99`, `monthlyFeeAccessControl.service.ts:198, 307-310` | Sets `User.financialAccessStatus = 'RESTRICTED'` for `CENTER_STUDENT` only (**M-1**). Does **not** update `StudentTeacher.accessStatus` (causing **C-1** bypass). |
| **Automated Daily Lock (BRD)** | `brdDailyLock.scheduler.ts` | System cron / `PRIMARY_MANAGER` manual trigger | `brdDailyLock.scheduler.ts:52-281` | Transitions `StudentTeacher.accessStatus` to `GRACE_PERIOD` / `LOCKED` for unpaid `StudentMonthlySubscription` rows. No PG advisory lock (**H-2**). |
| **Suspension / Reactivation** | None | N/A | `user.controller.ts:938-1049` | No administrative suspend/reactivate endpoint exists; only `DELETE /api/users/:id` and `POST /api/users/bulk-delete` (`PRIMARY_MANAGER` only, hard-deletes user without calling `revokeAllUserSessions()`, **M-2**). |
| **Course Enrollment** | `POST /api/courses/:id/enroll` | `ONLINE_STUDENT`, `CENTER_STUDENT`, `STUDENT` | `course.controller.ts:460-537` | Paid courses require `Payment.status = 'COMPLETED'` (without verifying `Payment.amount >= course.price`, **H-4**); free courses allow direct enrollment without teacher-scoped financial check. |
