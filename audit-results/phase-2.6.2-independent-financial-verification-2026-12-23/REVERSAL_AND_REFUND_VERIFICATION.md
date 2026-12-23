# Phase 2.6.2 — Reversal & Refund Verification

## 1. Separation of Duties on Reversals (`POLICY 05` / `H-1`) — **`VERIFIED CLOSED`**
- **Institutional Accounting:**
  - `POST /api/accounting/collections/:id/reversal-request` (`accounting.routes.ts:62`, `collections.controller.ts:729`): Strictly `ACCOUNTANT` (assigned branch).
  - `POST /api/accounting/reversals/:adjustmentId/review` (`accounting.routes.ts:63`, `collections.controller.ts:896, 923`): Strictly canonical `PRIMARY_MANAGER`; anti-self-approval (`preparedById !== reviewerId`); atomic `updateMany` claim; restores `StudentObligation`; checks `cashbox.currentBalance >= cashToDeduct`; marks `Collection.status = 'REVERSED'`; re-evaluates student financial access.
- **BRD Cancellation:**
  - `POST /api/accountant/payments/:paymentId/cancel-request` (`brdSubscription.routes.ts:183`, `brdSubscription.service.ts:1254-1367`): Strictly `ACCOUNTANT` (branch-scoped); creates `FinancialAdjustment` (`[BRD_CANCEL:<id>]`).
  - `POST /api/manager/payments/:paymentId/cancel` (`brdSubscription.routes.ts:150`, `brdSubscription.controller.ts:1600-1652`, `brdSubscription.service.ts:1374-1568`): Strictly canonical `PRIMARY_MANAGER`; eliminates the `409` deadlock; supports `APPROVE`/`REJECT`; reverts subscriptions to `UNPAID`; re-locks student access.
  - *Cleanup note:* Remove unwired legacy `BrdSubscriptionService.cancelPayment` (`brdSubscription.service.ts:1573-1648`) and update mirrored `Collection.status = 'REVERSED'` inside `reviewBrdPaymentCancellation`.

## 2. Online Payment Refunds, Voids & Chargebacks (`POLICY 07` / `C-4`) — **`VERIFIED CLOSED` (App Layer)**
- `services/course-service/src/controllers/payment.controller.ts:304-338`: Verifies cryptographic signature (`signatureValid === true`), acquires `pg_advisory_xact_lock`, skips already-`REFUNDED` payments idempotently, atomically transitions `status -> 'REFUNDED'`, and deletes **only** `CourseEnrollment(studentId, courseId)`. Unrelated courses and `User.financialAccessStatus` remain untouched.
- `services/analytics-service/src/controllers/stripe.webhook.ts:445-487`: Handles `charge.refunded` and `charge.dispute.created` idempotently, revoking **only** the affected `CourseEnrollment`.
- *Concurrency note:* `stripe.webhook.ts:457` locks on `providerOrderIds[0]` without `withSerializedOrderKey` / `resolveStripeCanonicalIds`, which should be aligned with `payment_intent.succeeded` during `H-2` hardening.
