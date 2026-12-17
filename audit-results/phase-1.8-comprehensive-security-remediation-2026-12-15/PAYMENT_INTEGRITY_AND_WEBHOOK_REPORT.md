# Phase 1.8 — Payment Integrity & Webhook Hardening Report (`SEC-03`)

**Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Classification:** **`PARTIALLY VERIFIED`**  
**Payment Activation Readiness:** **`LOCAL MOCK TESTING ONLY`** / **`NOT READY FOR REAL PAYMENT ACTIVATION`**

---

## 1. Stripe Identifier Normalization, Locking & Transaction Scope
- **Unified Identifier Strategy (`services/analytics-service/src/controllers/stripe.webhook.ts:38-58`, `services/course-service/src/services/payment/stripe.provider.ts:98-112`):**
  - `resolveStripeCanonicalIds(obj)` resolves `checkout.session.completed` (`cs_*` + `payment_intent: pi_*`) and `payment_intent.*` (`pi_*`) to the **exact same canonical `providerOrderId`** (`paymentIntentId || sessionId`) and looks up existing `Payment` rows across `lookupIds = [paymentIntentId, sessionId]` (preserving legacy `cs_*` records).
  - Both `analytics-service` and `course-service` now use the **same deterministic lock key namespace** `stripe-pay:<canonicalOrderId>` with PostgreSQL transaction-scoped `pg_advisory_xact_lock(hashtext(lockKey))` inside `db.$transaction` (and `withSerializedOrderKey` in `analytics-service`).
  - `course-service/src/controllers/payment.controller.ts` now acquires `pg_advisory_xact_lock` on **both** the success branch AND the failure branch (`L211-220`), fails closed when `!course.institutionId || course.institutionId !== callerInstitutionId` (`L43-45`), persists `institutionId` and `branchId` on `Payment.create` (`L68-78`), verifies matching `provider` (`L157-159`), and blocks cross-institution payment-to-course enrollment (`L161-164`).
  - `analytics-service/stripe.webhook.ts` rejects cross-institution `metadata.institutionId` mismatches and transitions existing `PENDING` records safely without downgrading `COMPLETED` or duplicating `FAILED`.

## 2. Exact Minor-Unit Amount, Overpayment & Currency Validation
- Added `parseExactMinorUnits(amount)` (`payment.controller.ts:10-18`): rejects `NaN`, `Infinity`, `<= 0`, and invalid sub-cent fractional precision (`> 2` decimal places, e.g., `10.999`).
- **Overpayment Rejected:** `payment.controller.ts:183-195` and `stripe.webhook.ts:141-147` require exact equality (`paidMinor === expectedMinor`). Both underpayments AND overpayments are rejected (marked `FAILED`, never auto-enrolled) because no refund/credit policy exists in the business logic.
- **Currency Fail-Closed:** `payment.controller.ts:178-186` rejects missing or mismatched `verification.currency` (removed previous fail-open fallback). *(Minor adversarial review note: `stripe.webhook.ts:123` still tolerates `session.currency === undefined` for legacy synthetic fixtures; live Stripe Checkout Sessions always include `currency`, and this should be tightened alongside Phase 2.)*

## 3. Paymob & Fawry Callback Hardening
- **`services/course-service/src/services/payment/paymob.provider.ts:104-176`:**
  - Accepts HMAC from query/body (`hmac`) OR `x-paymob-hmac` header (`signature`).
  - Extracts order ID safely whether `obj.order` is an object `{ id }` or primitive.
  - Explicitly requires `success === true`, `pending !== true`, `is_voided !== true`, `is_refunded !== true`, `error_occured !== true`, matching `PAYMOB_INTEGRATION_ID` (when configured), positive integer `amount_cents`, and non-empty `currency`.
  - Preserves constant-time SHA-512 `crypto.timingSafeEqual`.
- **`services/course-service/src/services/payment/fawry.provider.ts:90-124`:**
  - Guards undefined fields in SHA-256 concatenation and normalizes hex casing before `timingSafeEqual`.

## 4. Honest Idempotency & Remaining Phase 2 Blockers
| Guarantee Level | Status | Notes |
|---|---|---|
| Process-level serialization | **YES** | `withSerializedOrderKey` (analytics) + transaction lock. |
| Cross-process serialization | **APPLICATION-LEVEL (PG advisory lock)** | Unified `stripe-pay:<id>` key across services on PostgreSQL. |
| Transaction-level atomicity | **YES** (`course-service`) | Atomic `Payment` + `CourseEnrollment` upsert in `$transaction`. |
| Database-constraint-backed uniqueness | **NO (Deferred to Phase 2)** | `Payment.providerOrderId` lacks `@unique` and no `WebhookEvent(eventId @unique)` table exists. |
| Guaranteed exactly-once processing | **NOT CLAIMED** | Cannot be guaranteed without Phase 2 DB unique constraints. |
| Official Paymob / Fawry Spec Compliance | **UNVERIFIED** | No official vendor specification document exists in the repo. |
