# Phase 2.6.1 — Reversal & Refund Remediation (`POLICIES 05, 07` / `C-4` / `H-1`)

- **Classification:** **`CLOSED` (App Layer) / `BLOCKED BY SCHEMA APPROVAL` (`Payment.providerOrderId @unique`)**

## 1. Separation of Duties on Reversals (`POLICY 05` / `H-1`)
- **Institutional Accounting (`accounting.routes.ts`, `collections.controller.ts`):**
  - `POST /api/accounting/collections/:id/reversal-request` (`requestReversal`): Restricted strictly to `ACCOUNTANT` (assigned branch), with transactional `pg_advisory_xact_lock` duplicate-reversal guard and atomic `FinancialAuditEvent`.
  - `POST /api/accounting/reversals/:adjustmentId/review` (`reviewReversal`): Restricted strictly to canonical `PRIMARY_MANAGER` (`requirePrimaryManager`), with anti-self-approval (`preparedById !== reviewerId`). Accountants receive `403 PRIMARY_MANAGER_REVERSAL_APPROVAL_ONLY`.
- **BRD Payment Cancellation (`brdSubscription.routes.ts`, `brdSubscription.controller.ts`, `brdSubscription.service.ts`):**
  - Eliminated the unconditional `409 DUAL_CONTROL_REQUIRED` deadlock.
  - `POST /api/accountant/payments/:paymentId/cancel-request` (`requestBrdPaymentCancellation`): Accountant creates a pending `FinancialAdjustment` (`[BRD_CANCEL:<paymentId>]`) + `FinancialAuditEvent` inside `$transaction`.
  - `POST /api/manager/payments/:paymentId/cancel` (`reviewBrdPaymentCancellation`, `requirePrimaryManager`): Primary Manager approves or rejects; approval preserves original `SubscriptionPayment` & `BranchSequentialReceipt`, sets `status = 'CANCELLED'` with actor/reason/timestamp, reverts linked `StudentMonthlySubscription` items to `UNPAID`, posts a compensating `COLLECTION_REVERSED` `CashboxTransaction`, re-locks `StudentTeacher` (`LOCKED`) and `User` (`RESTRICTED`), and writes `StudentAuditLog` + `FinancialAuditEvent` atomically.
- **Cashbox Reconciliation Immutability (`cashbox.controller.ts`):**
  - Accountants attempting to overwrite an existing daily `CashboxReconciliation` receive `409 RECONCILIATION_IMMUTABLE_FOR_ACCOUNTANT`; only `PRIMARY_MANAGER` may resolve/update, with atomic `FinancialAuditEvent`.

## 2. Online Payment Refunds, Voids & Chargebacks (`POLICY 07` / `C-4`)
- `services/course-service/src/controllers/payment.controller.ts`: Verified `REFUNDED`, `VOIDED`, or `CHARGEBACK` webhooks acquire `pg_advisory_xact_lock`, idempotently transition `Payment.status` → `'REFUNDED'`, and delete **only** the affected `CourseEnrollment` (`studentId, courseId`), preserving unrelated courses and account status.
- `services/analytics-service/src/controllers/stripe.webhook.ts`: Handles `charge.refunded` and `charge.dispute.created` under the unified `stripe-pay:` advisory lock, idempotently transitioning `Payment.status` → `'REFUNDED'` and deleting **only** the affected `CourseEnrollment`.
