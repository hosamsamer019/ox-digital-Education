# Phase 2.6.1 — Financial Ledger & Student Activation Remediation (`POLICIES 02, 03, 04, 06` / `C-2`)

- **Classification:** **`CLOSED` (App Layer) / `BLOCKED BY SCHEMA APPROVAL` (Dedicated Enums)**

## 1. Initial Student Activation State (`POLICY 04`)
- `services/user-service/src/services/brdSubscription.service.ts`: `createStudentWithTeacherOwnership` creates `CENTER_STUDENT` accounts with `User.financialAccessStatus = 'LOCKED'` and `StudentTeacher.accessStatus = 'LOCKED'`; `ONLINE_STUDENT` accounts remain `ACTIVE` (Policy 07).
- `services/user-service/src/controllers/user.controller.ts`: `createUser` (`POST /api/users`) explicitly sets `financialAccessStatus: 'LOCKED'` for newly created `CENTER_STUDENT` accounts, closing the Prisma `@default(ACTIVE)` bypass.

## 2. Strict Payment Recording & Manager Approval Separation (`POLICY 03`)
- **Institutional Accounting (`collections.controller.ts` & `accounting.routes.ts`):**
  - `POST /api/accounting/collections` (`createCollection`): When `userRole === 'ACCOUNTANT'`, defers FIFO `StudentObligation` allocation (`remainingToAllocate = 0`) and does **not** invoke `MonthlyFeeAccessControlService`, preventing both synchronous and hourly-scheduler reactivation before approval.
  - `POST /api/accounting/collections/:id/approve` (`approveCollection`, `requirePrimaryManager`): Strictly canonical `PRIMARY_MANAGER` only; enforces anti-self-approval (`cashierUserId !== approverId`); performs FIFO `StudentObligation` allocation + `COLLECTION_APPROVED` `FinancialAuditEvent` atomically under `pg_advisory_xact_lock`; then calls `MonthlyFeeAccessControlService.evaluateStudentFinancialAccess(..., 'MANAGER_COLLECTION_APPROVAL')`.
  - `monthlyFeeAccessControl.service.ts`: Allows `LOCKED -> ACTIVE` ONLY when `!hasOverdueMonthlyFee` and `triggeredBy === 'MANAGER_COLLECTION_APPROVAL'`.
- **BRD Subscriptions (`brdSubscription.service.ts`, `brdSubscription.controller.ts`, `brdSubscription.routes.ts`):**
  - `POST /api/accountant/payments` (`recordSubscriptionPayment`): Creates `SubscriptionPayment` with `status: 'PENDING_APPROVAL'`, mirrors atomically into `Collection` + `Cashbox` + `CashboxTransaction` + `FinancialAuditEvent` (`POLICY 02`), keeps `StudentMonthlySubscription` as `UNPAID`, and does **not** unlock `StudentTeacher`.
  - `POST /api/manager/payments/:paymentId/approve` (`approveSubscriptionPayment`, `requirePrimaryManager`): Enforces anti-self-approval, marks linked subscriptions `PAID`, checks **all** overdue `StudentMonthlySubscription` rows and overdue `StudentObligation` rows (`POLICY 06`), and restores `ACTIVE` ONLY when zero overdue obligations remain.
