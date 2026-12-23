# Phase 2.6 — Payment Verification Audit

Audit of all three payment pathways present in the codebase and their verification, partial-payment, reversal, and refund behaviors.

---

## 1. Three Disjoint Payment Ledgers (Architectural Defect — `C-2`)

| Subsystem | Models (`schema.prisma`) | Entry Controller | Updates Cashbox? | Updates `User.financialAccessStatus`? | Updates `StudentTeacher.accessStatus`? | Grants `CourseEnrollment`? |
|---|---|---|---|---|---|---|
| **1. BRD Monthly Subscriptions** | `SubscriptionPayment`, `StudentMonthlySubscription`, `BranchSequentialReceipt` | `brdSubscription.controller.ts` / `brdSubscription.service.ts` | **No** | **No** | **Yes** (`ACTIVE`) | No |
| **2. Institutional Center Accounting** | `Collection`, `CollectionTender`, `CollectionAllocation`, `StudentObligation`, `Cashbox` | `collections.controller.ts` | **Yes** (CASH tenders) | **Yes** (`CENTER_STUDENT` only) | **No** | No |
| **3. Online Course Payments** | `Payment` (`PENDING \| PROCESSING \| COMPLETED \| FAILED \| REFUNDED`) | `payment.controller.ts`, `stripe.webhook.ts` | **No** | **No** | **No** | **Yes** (via `enrollCourse` or webhook) |

Because these three ledgers are unsynchronized, paying via BRD leaves Institutional obligations overdue (and Cashbox uncredited), while paying via Institutional Accounting leaves BRD `StudentMonthlySubscription` unpaid (and `StudentTeacher` locked).

---

## 2. Partial Payment Verification

1. **BRD Subscriptions (`brdSubscription.service.ts:849-854, 927-931`):**
   - **Single-month partial payment:** Strictly rejected (`Math.round(amount * 100) === Math.round(calculatedTotalDue * 100)`).
   - **Multi-month arrears partial payment (CRITICAL BYPASS):** Paying only 1 month out of 3 overdue months succeeds and unconditionally executes `studentTeacher.update({ data: { accessStatus: 'ACTIVE' } })` (`line 930`), never checking remaining `UNPAID` overdue months.
2. **Institutional Collections (`collections.controller.ts:288-310`, `monthlyFeeAccessControl.service.ts:282-361`):**
   - Accepts partial payments (`PARTIALLY_PAID` FIFO allocation).
   - `evaluateStudentFinancialAccess()` only restores `User.financialAccessStatus = 'ACTIVE'` when `overdueMonthlyObligations.length === 0` — **provided** `MonthlyFeePolicy` is configured and enabled (`line 207` fails open if unconfigured) and the student is `CENTER_STUDENT` (`line 198` excludes `ONLINE_STUDENT`).
3. **Paid Course Enrollment (`course.controller.ts:504-520`):**
   - `enrollCourse` checks only `db.payment.findFirst({ where: { userId, courseId, institutionId, status: 'COMPLETED' } })` — it **does not verify `payment.amount >= course.price`** (**H-4**).

---

## 3. Refunds, Reversals & Cancellations (`C-4`, `H-1`)

- **Paymob / Fawry Webhooks (`payment.controller.ts:294-302`):** Verified `REFUNDED` and `VOIDED` callbacks return `200 OK` without updating `Payment.status` or deleting `CourseEnrollment`.
- **Stripe Webhook (`stripe.webhook.ts:102-453`):** `charge.refunded` and `charge.dispute.created` are unhandled; `customer.subscription.deleted` (`lines 445-449`) logs only.
- **BRD Cancellation (`brdSubscription.controller.ts:1652-1660`):** `POST /api/manager/payments/:paymentId/cancel` unconditionally returns `409 DUAL_CONTROL_REQUIRED` — deadlocking cancellation with no alternative reversal path.
- **Institutional Reversal (`accounting.routes.ts:59-60`, `collections.controller.ts:655-870`):** `PRIMARY_MANAGER` requests reversal, but **`ACCOUNTANT` approves or rejects it** (`lines 787-793`), inverting the governance chain, and `requestReversal` has a non-transactional TOCTOU duplicate-request race (`lines 688-745`).
