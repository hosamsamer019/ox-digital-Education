# Payment State Transition Matrix (Phase 1.11)

**Schema Enum (`packages/database/prisma/schema.prisma:790-796`):** `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `REFUNDED`  
*(Note: `AUTHORIZED` and `VOIDED` do NOT exist in `PaymentStatus`; `PROCESSING` and `REFUNDED` are never written anywhere in the codebase.)*

---

## 1. Transition Matrix — Actual Observed Code Behavior vs. Required Integrity Behavior

| Current DB State | Incoming Verified Provider State | Permitted? (Actual Code) | Actual Resulting DB State | Enrollment Effect (Actual) | Accounting Ledger Effect | Idempotent? | Delayed Event Overwrite Risk |
|---|---|---|---|---|---|---|---|
| *(None — missing row)* | `PAID` (`course-service`) | Dropped (`payment.controller.ts:157`) | *(None — dropped with HTTP 200)* | **NONE (Paid student unenrolled!)** | None | N/A | **HIGH:** Race with `createPayment` drops payment permanently |
| *(None — missing row)* | `PAID` (`analytics-service` checkout) | Allowed (`stripe.webhook.ts:179`) | `COMPLETED` (with `courseId: null`) | **NONE (Paid student unenrolled!)** | None | Partial (in-process + advisory lock; no `@unique`) | **HIGH:** Duplicate `PENDING` row if `createPayment` commits after |
| `PENDING` | `PENDING` | No-op (`payment.controller.ts:248`) | `PENDING` | None | None | Yes | No |
| `PENDING` | `AUTHORIZED` (uncaptured) | No-op (`payment.controller.ts:248`) | `PENDING` | None (Correct: uncaptured must not enroll) | None | Yes | No |
| `PENDING` | `PAID` (`course-service`) | **CRASHES ON REAL PRISMA (`PAY-01`)** | `PENDING` (HTTP 500) | **NONE (Broken in live runtime)** | None | Intended yes (broken) | Blocked by `PAY-01` |
| `PENDING` | `PAID` (`analytics-service` checkout) | Allowed (`stripe.webhook.ts:147`) | `COMPLETED` | `CourseEnrollment.upsert` if `existing.courseId` | None | Yes (conditional `updateMany` + `upsert`) | No (guarded by `status: 'PENDING'`) |
| `PENDING` | `PAID` (`analytics-service` `payment_intent.succeeded`) | **UNHANDLED (`stripe.webhook.ts:264`)** | `PENDING` (HTTP 200) | **NONE (Paid student unenrolled!)** | None | N/A | Drops event permanently |
| `PENDING` | `FAILED` | Allowed (`payment.controller.ts:260` / `stripe.webhook.ts:222`) | `FAILED` | None | None | Yes | **MEDIUM:** `payment.controller.ts:260` lacks `provider` filter |
| `PENDING` | `VOIDED` | Ignored (`payment.controller.ts:248`) | `PENDING` (stays pending forever) | None | None | Yes | Stale `PENDING` row never closed |
| `PENDING` | `REFUNDED` | Ignored (`payment.controller.ts:248`) | `PENDING` | None | None | Yes | Stale `PENDING` row |
| `PENDING` | `UNKNOWN` / omitted | Ignored (`payment.controller.ts:248-253`) | `PENDING` | None | None | Yes | Safe (does not brick `PENDING`) |
| `COMPLETED` | `PAID` (duplicate) | Idempotent recovery (`payment.controller.ts:172` / `stripe.webhook.ts:160`) | `COMPLETED` | `CourseEnrollment.upsert` (opportunistic recovery; crashes in `course-service` due to `PAY-01`) | None | Yes | No |
| `COMPLETED` | `FAILED` (delayed/out-of-order) | Rejected (`status: 'PENDING'` guard) | `COMPLETED` | Retained | None | Yes | Protected (cannot downgrade `COMPLETED -> FAILED`) |
| `COMPLETED` | `PENDING` / `AUTHORIZED` (delayed) | Ignored | `COMPLETED` | Retained | None | Yes | Protected |
| `COMPLETED` | `REFUNDED` | **IGNORED (`PAY-04`)** | **Stays `COMPLETED` (DEFECT)** | **Retained forever (DEFECT / Policy Unresolved)** | None (Revenue stays inflated!) | No | Refund completely lost (HTTP 200) |
| `COMPLETED` | `VOIDED` | **IGNORED (`PAY-04`)** | **Stays `COMPLETED` (DEFECT)** | **Retained forever (DEFECT / Policy Unresolved)** | None | No | Void completely lost (HTTP 200) |
| `FAILED` | `PAID` (delayed / retry on same order) | Ignored (`payment.status !== 'PENDING'`) | `FAILED` | None | None | Yes | **MEDIUM:** If a transient error or Paymob integration mismatch marked `FAILED`, a later valid capture on the same order cannot recover |
| `FAILED` | `FAILED` (duplicate) | No-op | `FAILED` | None | None | Yes | Safe |
| `REFUNDED` | Any | Unreachable (`REFUNDED` never written) | N/A | N/A | None | N/A | N/A |

---

## 2. All Paths Capable of Mutating `Payment.status`

Exhaustive repository search confirmed **only two files** mutate `Payment.status`:
1. `services/course-service/src/controllers/payment.controller.ts` (lines 78, 166, 211, 218, 260)
2. `services/analytics-service/src/controllers/stripe.webhook.ts` (lines 144, 147, 179, 222, 239)

No admin UI, accounting controller, or background job mutates `Payment.status`. (`brdSubscription.controller.ts` mutates `SubscriptionPayment.status`, a separate table.)
