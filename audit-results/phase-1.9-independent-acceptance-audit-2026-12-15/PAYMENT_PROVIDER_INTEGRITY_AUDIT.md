# Phase 1.9 — Workstream F: Stripe, Paymob & Fawry Payment Integrity Audit (`SEC-03`)

**Classification:** **`PARTIALLY VERIFIED`**  
**Real Payment Activation Readiness:** **`LOCAL MOCK TESTING ONLY`** *(Real activation **`NOT READY`** / **`BLOCKED`** on Phase 2 schema, state-machine fixes & official vendor specs)*

---

## 1. Independently Verified Application-Level Controls
- **Raw-Body Signature Verification:** `analytics-service/src/index.ts:20-26`, `course-service/src/index.ts:36-40`, `stripe.webhook.ts:82-97`, `stripe.provider.ts:70-96`.
- **Canonical Stripe IDs & Unified Lock Namespace:** `resolveStripeCanonicalIds` (`stripe.webhook.ts:43-61`) and `stripe.provider.ts:98-112` resolve `cs_*` + `payment_intent` and `pi_*` to `paymentIntentId || sessionId`, locking on identical `stripe-pay:<id>` via `pg_advisory_xact_lock` in both services (including failure branch in `payment.controller.ts:226-236`).
- **Exact Minor Units & Overpayment Rejection:** `parseExactMinorUnits` (`payment.controller.ts:10-18`) rejects non-finite, `<= 0`, and sub-cent precision (`> 2` decimals); both `payment.controller.ts:176-196` and `stripe.webhook.ts:140-146` reject underpayment AND overpayment (`paidMinor !== expectedMinor`).
- **Cross-Institution Course Protection:** `payment.controller.ts:37-49,165-168` fails closed (`403`/`FAILED`) on missing or mismatched `course.institutionId`.
- **Paymob & Fawry Constant-Time Comparison:** `paymob.provider.ts:99-146` (SHA-512 `timingSafeEqual`, `x-paymob-hmac` support, object/primitive `obj.order`) and `fawry.provider.ts:82-117` (SHA-256 `timingSafeEqual`, undefined-field guards).

## 2. Concrete Remaining Defects & Limitations

| Severity | Provider / Location | Finding |
|---|---|---|
| **HIGH** | Stripe (`analytics-service/stripe.webhook.ts:135-152` vs `course-service/payment.controller.ts:169-172`) | **Cross-service completion race drops enrollment:** `analytics-service` transitions `PENDING -> COMPLETED` without creating `CourseEnrollment`; if it runs before `course-service`, `course-service` exits early seeing `status !== 'PENDING'`, leaving the student paid but unenrolled. |
| **HIGH** | Stripe, Paymob & Fawry (`stripe.provider.ts:98-112`, `paymob.provider.ts:161-177`, `fawry.provider.ts:119-125`, `payment.controller.ts:225-236`) | **Non-terminal callbacks brick payments:** Legitimate intermediate states (Stripe `payment_status: 'unpaid'`, Paymob `pending: true`, Fawry `UNPAID`/`NEW`) return `{ success: false, signatureValid: true, providerOrderId }`, causing `payment.controller.ts:225-236` to permanently mark `PENDING -> FAILED` so later `PAID`/`succeeded` callbacks are ignored. |
| **HIGH** | Paymob (`paymob.provider.ts:155-170`) | Accepts uncaptured auth-only holds (`is_auth === true && !is_capture && !is_standalone_payment`) and fails open on `integrationMatches` when `PAYMOB_INTEGRATION_ID` is unset. |
| **HIGH** | Fawry (`fawry.provider.ts:74, 108-125`) | `currency` and `paymentAmount` are not covered by the SHA-256 signature (defaulting currency to `'EGP'`); `createPaymentIntent` may persist `merchantRefNum` while `verifyPayment` always returns `fawryRefNumber`. |
| **MEDIUM** | Stripe (`analytics-service/stripe.webhook.ts:123,141-142,169,185-231`) | Fails open when `session.currency === undefined` (defaults to `'EGP'`); `payment_intent.payment_failed` does not enforce `expectedInstId` or find legacy `cs_*`-only rows when `checkoutSessionId` is absent from metadata; `* 100` assumes 2-decimal currencies. |
| **MEDIUM** | Paymob & Fawry (`paymob.provider.ts:19-22`, `fawry.provider.ts:17-19`) | Top-level `process.env` capture executes before `dotenv.config()`, affecting `createPaymentIntent` when loaded from `.env`. |
| **BLOCKER (Phase 2)** | `packages/database/prisma/schema.prisma:425,433,440` | **No DB `@unique` on `Payment.providerOrderId`**, **no `WebhookEvent` idempotency table**, and **`Payment.amount` is `Float`**. Advisory locks are cooperative application-level serialization only — **exactly-once processing is NOT guaranteed**. |
| **BLOCKER (External)** | Repo-wide | **No official Paymob or Fawry vendor specification document exists in the repository.** Official cryptographic interoperability is **`NOT VERIFIED`**. |
