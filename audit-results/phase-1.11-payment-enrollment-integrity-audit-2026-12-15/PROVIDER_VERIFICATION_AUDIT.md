# Provider Verification Audit — Stripe, Paymob, and Fawry (Phase 1.11)

---

## 1. Stripe (`stripe.provider.ts` & `analytics-service/stripe.webhook.ts`)

| Check | Status | Exact Reference | Finding / Limitation |
|---|---|---|---|
| Cryptographic Signature | **PASS (Code)** | `stripe.provider.ts:83-87`, `stripe.webhook.ts:93` | Uses official `stripe.webhooks.constructEvent(rawBody, sig, webhookSecret)` with lazy client initialization. |
| Raw-Body Handling | **PARTIAL** | `course-service/src/index.ts:36-40`, `analytics-service/src/index.ts:20-26` | `analytics-service` uses `express.raw({ type: 'application/json' })` correctly, but mounts `analyticsRateLimiter` BEFORE the webhook (`line 27`). `course-service` relies on `express.json({ verify })` which only populates `req.rawBody` for `application/json`. |
| Event Coverage | **FAIL (`PAY-03`, `PAY-04`)** | `stripe.provider.ts:43, 98-149`, `stripe.webhook.ts:102-265` | `createPaymentIntent` creates a `PaymentIntent` (`pi_...`), yet `analytics-service` ignores `payment_intent.succeeded` (`line 264`). Neither service handles `charge.refunded`, `charge.dispute.created`, `payment_intent.canceled`, or `payment_intent.amount_capturable_updated`. |
| Amount & Currency | **FAIL (`PAY-06`, `PAY-07`)** | `stripe.provider.ts:124`, `stripe.webhook.ts:123, 140-142` | `stripe.provider.ts:124` uses `intent.amount / 100` instead of `intent.amount_received / 100` (partial capture risk). `stripe.webhook.ts:123, 142` fails OPEN when `session.currency === undefined`, and uses `Math.round(Number(existing.amount) * 100)` instead of `parseExactMinorUnits`. |
| Metadata & Tenant Isolation | **FAIL (`PAY-06`)** | `stripe.provider.ts:46-50`, `stripe.webhook.ts:175, 235` | `createPaymentIntent` does not include `institutionId` in metadata, causing `analytics-service`'s `expectedInstId` check to be skipped. `analytics-service` never checks `course.institutionId` or `existing.userId` on `PENDING` updates. |
| Canonical Order ID | **FAIL (`PAY-03`)** | `stripe.webhook.ts:43-61`, `payment.controller.ts:153` | `course-service` queries single `providerOrderId` only. `analytics-service` queries `lookupIds`, but `payment_intent.*` lacks `metadata.checkoutSessionId` unless explicitly injected, causing `cs_` vs `pi_` split rows. |

---

## 2. Paymob (`paymob.provider.ts`)

| Check | Status | Exact Reference | Finding / Limitation |
|---|---|---|---|
| Cryptographic Signature | **PARTIAL (Unverified Spec)** | `paymob.provider.ts:124-152` | SHA-512 HMAC over 20 fields with `crypto.timingSafeEqual` and `obj.order.id` extraction. **Blocker:** Official Paymob merchant specification is not present in the repository; real payload field formatting (booleans, nulls, wallet/card `source_data`) is not externally verified. |
| `createPaymentIntent` Safety | **FAIL (`PAY-07`)** | `paymob.provider.ts:32-38, 53-65, 71-99` | None of the 3 `fetch()` calls check `res.ok` or validate `data.token`, `order.id`, or `paymentKey.token`. On API error, `String(order.id)` persists literal `"undefined"` as `providerOrderId`. `integration_id` defaults to `0` (`line 89`). |
| Integration ID Validation | **PARTIAL (`PAY-07`)** | `paymob.provider.ts:174-188` | Fails closed (`503`) if `PAYMOB_INTEGRATION_ID` is unset. However, when `integrationMatches` is false, it returns `signatureValid: true, paymentState: 'FAILED', providerOrderId`, causing `payment.controller.ts:260` to mark a matching `PENDING` payment `FAILED`! Should return `paymentState: 'UNKNOWN'` or reject without mutating DB. |
| Auth vs Capture / Void / Refund | **PARTIAL (`PAY-04`)** | `paymob.provider.ts:183-203` | Correctly classifies uncaptured `is_auth` as `AUTHORIZED`, `pending` as `PENDING`, `is_voided` as `VOIDED`, `is_refunded` as `REFUNDED`. However, `payment.controller.ts` discards `VOIDED`/`REFUNDED` without DB or enrollment action. |

---

## 3. Fawry (`fawry.provider.ts`)

| Check | Status | Exact Reference | Finding / Limitation |
|---|---|---|---|
| Cryptographic Signature | **UNVERIFIED (`PAY-07`)** | `fawry.provider.ts:114-123` | Uses SHA-256 of `merchantCode + merchantRefNumber + fawryRefNumber + orderAmount + orderStatus + securityKey` with `timingSafeEqual`. **Blocker:** Official Fawry V2 callback spec is not in repo; real Fawry callbacks commonly include `paymentAmount`, `fawryFees`, `paymentTime`, `paymentMethod`, and `.toFixed(2)` formatting. |
| Order ID Matching | **FAIL (`PAY-07`)** | `fawry.provider.ts:72-83, 157` | `createPaymentIntent` does not check `res.ok` and stores `data.referenceNumber || merchantRefNum`. `verifyPayment` ONLY returns `payload.fawryRefNumber`. If fallback `merchantRefNum` was stored, callbacks can NEVER match the `Payment` row. |
| Amount / Currency / Staging Default | **FAIL (`PAY-07`)** | `fawry.provider.ts:19, 130-150` | `FAWRY_BASE_URL` defaults to `https://atfawry.fawrystaging.com`. `paymentAmount !== orderAmount` uses raw floating-point `Number()` comparison instead of integer minor units. When `PAID` fails amount/currency validation, returns `paymentState: 'FAILED'` (bricks `PENDING`). |

---

## 4. Provider Registry & Contradictory Fields

- **`services/course-service/src/services/payment/index.ts:19-25`:** Case-sensitive lookup (`providers[name]`). `STRIPE` (as written by `analytics-service`) fails lookup in `course-service`.
- **`services/course-service/src/controllers/payment.controller.ts:142`:** Checks `if (verification.success)` without also requiring `verification.paymentState === 'PAID'`. While current providers derive `success` from `paymentState === 'PAID'`, controller-level defense-in-depth must require `verification.success === true && verification.paymentState === 'PAID'`.
