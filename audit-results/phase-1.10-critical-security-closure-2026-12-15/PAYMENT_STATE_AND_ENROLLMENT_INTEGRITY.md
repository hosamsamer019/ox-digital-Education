# Phase 1.10 — Workstream C: Payment State Machine & Enrollment Integrity (`SEC-03`)

**Classification:** **`PARTIALLY VERIFIED`**  
**Real Payment Activation Readiness:** **`LOCAL MOCK TESTING ONLY`** *(Real activation **`NOT READY`**)*  
**Phase 2A Schema Work Required?** **Yes** (`Payment.providerOrderId @unique`, `WebhookEvent`, `Float -> Decimal`)

---

## 1. Remediations Implemented
- **Explicit Provider State Machine (`payment.interface.ts`, `payment.controller.ts`):**
  - Added `PaymentProviderState = 'PAID' | 'PENDING' | 'AUTHORIZED' | 'FAILED' | 'VOIDED' | 'REFUNDED' | 'UNKNOWN'`.
  - `payment.controller.ts:245-266`: **ONLY** transitions `PENDING -> FAILED` when `verification.paymentState === 'FAILED'`. Non-terminal (`PENDING`, `AUTHORIZED`), `REFUNDED`, `VOIDED`, and `UNKNOWN`/omitted states never brick `PENDING` rows!
- **Cross-Service Stripe Enrollment Atomicity & Retry Recovery (`payment.controller.ts:170-189`, `stripe.webhook.ts:145-168`):**
  - `analytics-service/stripe.webhook.ts` now atomically upserts `CourseEnrollment` inside the same `$transaction` whenever completing a `PENDING` payment linked to `existing.courseId` (and idempotently ensures enrollment on `COMPLETED` retries).
  - `course-service/payment.controller.ts` also idempotently upserts `CourseEnrollment` when retrying an already-`COMPLETED` payment without re-updating `Payment` — closing the cross-service enrollment race from both ends.
  - `stripe.provider.ts:98-115`: Maps unpaid `checkout.session.completed` to `paymentState: 'PENDING'` (never terminal `FAILED`).
  - `stripe.webhook.ts:230-238`: Enforces `expectedInstId` on `payment_intent.payment_failed`.
- **Paymob Hardening (`paymob.provider.ts`):**
  - Rejects forged HMAC immediately (`signatureValid: false` -> `400`).
  - Fails closed with `503 MISSING_PROVIDER_SECRET` when `PAYMOB_INTEGRATION_ID` is unset.
  - Rejects uncaptured auth-only holds (`is_auth === true && !is_capture && !is_standalone_payment`) as `paymentState: 'AUTHORIZED'`, `success: false`.
  - Maps `pending: true` -> `'PENDING'`, `is_voided` -> `'VOIDED'`, `is_refunded` -> `'REFUNDED'`, `error_occured` -> `'FAILED'`.
  - Lazy runtime env reading in `createPaymentIntent`.
- **Fawry Hardening (`fawry.provider.ts`):**
  - Maps `UNPAID`/`NEW`/`PENDING` -> `paymentState: 'PENDING'` (never terminal `FAILED`), `REFUNDED` -> `'REFUNDED'`.
  - Validates `paymentAmount === orderAmount` when present, fails closed on missing `currency`, lazy runtime env reading in `createPaymentIntent`.

## 2. Remaining Deferred Limitations (Why Real Activation Remains Prohibited)
1. **Phase 2A Schema:** No DB `@unique` on `Payment.providerOrderId`, no `WebhookEvent` table, `Payment.amount` is `Float` (cannot claim guaranteed exactly-once processing).
2. **External Provider Specs:** No authoritative Paymob or Fawry vendor specification documents exist in the repository (`NOT VERIFIED` for official cryptographic interoperability; Fawry's unsigned `paymentAmount`/`currency` requires official vendor spec before production).
3. **Business Policy Deferred:** `REFUNDED`/`VOIDED` callbacks currently return `200` as no-ops (no invented refund/enrollment-revocation policy); `stripe.webhook.ts:123` tolerates `session.currency === undefined` for legacy fixtures.
