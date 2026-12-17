# OX-DIGITAL Education — Phase 1.7 Payment & Financial Integrity Assessment

**Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Authorized Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Scope:** Independent Read-Only Deep Audit of Objective B (Stripe, Paymob, Fawry, Concurrency, Idempotency, Monetary Precision & Activation Readiness)

---

## 1. Eight Mandatory Separate Verdicts

| # | Payment Integrity Dimension | Verdict | Primary Code Evidence |
|---|---|---|---|
| **1** | **Stripe webhook authenticity** | **PARTIALLY VERIFIED** | Raw-body capture verified (`analytics-service/src/index.ts:20-26`, `course-service/src/index.ts:36-40`) and `constructEvent` fail-closed verified (`stripe.webhook.ts:68`, `stripe.provider.ts:83`), **but** `analytics-service/stripe.webhook.ts` never validates course price, `courseId`, or `currency`. |
| **2** | **Stripe concurrency protection** | **NOT VERIFIED** | `withSerializedOrderKey` + `pg_advisory_xact_lock` serialize only identical `providerOrderId` within one service. Fails across services (`stripe:` vs `pay:` lock keys), across split identifiers (`cs_...` vs `pi_...`), on failure branch (`payment.controller.ts:190-195` omits advisory lock), and silently degrades if `$executeRaw` is absent. |
| **3** | **Stripe duplicate event handling** | **NOT VERIFIED** | No `event.id` (`evt_...`) deduplication table exists. `checkout.session.completed` keys on `session.id` (`cs_...`, `stripe.webhook.ts:86`) while `payment_intent.payment_failed` (`L128`) and `course-service/stripe.provider.ts:55,103,115` key on `intent.id` (`pi_...`). Two valid events for one charge can create two `COMPLETED` rows and double-count revenue. |
| **4** | **Paymob signature verification** | **PARTIALLY VERIFIED** | 20-field lexicographical HMAC-SHA512, `obj.order.id` extraction, fail-closed missing secret, and `timingSafeEqual` implemented (`paymob.provider.ts:98-144`). **Gaps:** No official Paymob spec in repo; ignores `x-paymob-hmac` header (`payload.signature`); breaks if `obj.order` is primitive (`L148`); omits `pending`, `is_voided`, `is_refunded`, `error_occured`, `integration_id`, and replay timestamp checks. |
| **5** | **Amount integrity** | **NOT VERIFIED** | `Payment.amount` (`schema.prisma:425`) and `Course.price` (`L269`) are IEEE-754 `Float`. `Math.round(amount * 100)` (`payment.controller.ts:143-144`) suffers half-cent drift (`1.005 * 100 -> 100`) with no fractional precision check. Overpayment (`paidMinor > expectedMinor`) is silently accepted (`L150`). |
| **6** | **Currency integrity** | **NOT VERIFIED** | `payment.controller.ts:142` defaults missing `verification.currency` to `expectedCurrency` (**fail-open**). `analytics-service/stripe.webhook.ts` does not validate Stripe `session.currency` at all (schema defaults to `'EGP'`). |
| **7** | **Payment state transitions** | **PARTIALLY VERIFIED** | One-way `PENDING -> COMPLETED/FAILED` enforced on same row (`payment.controller.ts:134,155,162,192`; `stripe.webhook.ts:140-145`). **Gaps:** Split `cs_...`/`pi_...` IDs allow `FAILED` and `COMPLETED` rows to coexist for the same payment; `createPayment` (`L32`) fails open on null `course.institutionId` and omits `institutionId`/`branchId` (`L56-66`); `handleWebhook` (`L125-126`) omits `provider` in lookup. |
| **8** | **Database-level uniqueness** | **NOT VERIFIED** | `packages/database/prisma/schema.prisma:433,440` defines `@@index([providerOrderId])` only — **NO `@unique` constraint** on `providerOrderId` or `(provider, providerOrderId)`, and no `WebhookEvent` uniqueness table. |

---

## 2. Stripe Concurrency & Idempotency Audit (All 12 Required Questions)

Inspected: `services/analytics-service/src/controllers/stripe.webhook.ts`, `services/analytics-service/src/index.ts`, `services/course-service/src/controllers/payment.controller.ts`, `services/course-service/src/services/payment/stripe.provider.ts`, `packages/database/prisma/schema.prisma`.

1. **Is the lock acquired before the relevant read and write?**
   - `stripe.webhook.ts:93-98, 135-140`: **Yes** for same `providerOrderId` (`withSerializedOrderKey` + `pg_advisory_xact_lock` inside `$transaction` before `findFirst`/`create`).
   - `payment.controller.ts:121-125`: **Yes** for success branch, **No** for failure branch (`L190-195` runs `updateMany` without advisory lock).
2. **Is the lock held for the entire transaction?**
   - **Yes.** `pg_advisory_xact_lock` is held by PostgreSQL until `COMMIT`/`ROLLBACK`; `withSerializedOrderKey` awaits the transaction promise before releasing in `finally`.
3. **Is the lock key deterministic for the same payment/event?**
   - **Partially.** Deterministic per `providerOrderId`, but uses 32-bit `hashtext(...)` and **inconsistent keys across paths**: `'stripe:' + session.id` (`stripe.webhook.ts:96`), `'stripe:' + intent.id` (`stripe.webhook.ts:138`), and `'pay:' + intent.id` (`payment.controller.ts:123`).
4. **Can two application instances use the same PostgreSQL lock safely?**
   - **Only for identical `providerOrderId` hitting the same service on PostgreSQL.** Without DB `@unique`, two instances processing different event IDs (`cs_...` vs `pi_...`) or hitting both services (`stripe:` vs `pay:`) are NOT serialized and create duplicate records.
5. **Is any process-local lock incorrectly treated as distributed protection?**
   - `inFlightOrderLocks` (`stripe.webhook.ts:19-36`) is explicitly process-local and paired with `pg_advisory_xact_lock`. However, `if (typeof tx.$executeRaw === 'function')` (`L95, 137`; `payment.controller.ts:122`) silently skips the DB lock if `$executeRaw` is unavailable, silently degrading to process-local-only.
6. **Can a failed transaction release or bypass the lock?**
   - **Safe.** `withSerializedOrderKey` releases in `finally` (`L30-35`); PostgreSQL releases `pg_advisory_xact_lock` on rollback; `stripe.webhook.ts:177-180` returns HTTP 500 for retry.
7. **Can different event IDs refer to the same underlying payment?**
   - **YES — Critical Defect.** `checkout.session.completed` keys on `session.id` (`cs_...`, `stripe.webhook.ts:86`) ignoring `session.payment_intent`, while `payment_intent.payment_failed` (`L128`) and `course-service/stripe.provider.ts:55,103,115` key on `intent.id` (`pi_...`). There is no `event.id` (`evt_...`) deduplication table.
8. **Can retries produce duplicate financial effects?**
   - **No** for retries of the exact same event/order ID; **Yes** across different event types for the same underlying payment (see #7 and #11).
9. **Can an event be marked processed before its financial transaction commits?**
   - **No.** HTTP 200 `{ received: true }` is returned only after `await db.$transaction(...)` commits.
10. **Can a FAILED event overwrite a completed payment?**
    - **Not on the same row** (`stripe.webhook.ts:140-145`; `payment.controller.ts:192`). **However**, split `cs_...`/`pi_...` identifiers allow a `FAILED` row (`pi_...`) to coexist alongside a `COMPLETED` row (`cs_...`) for the same checkout.
11. **Can two different successful events complete the same payment twice?**
    - **YES.** `checkout.session.completed` (`cs_...`) on `analytics-service` and `payment_intent.succeeded` (`pi_...`) on `course-service` both succeed for the same charge, double-counting revenue in `getAdminAnalytics` (`analytics.controller.ts:137-152`).
12. **Are payment and enrollment changes atomic?**
    - `course-service/payment.controller.ts:121-185`: **Yes** (`tx.payment.updateMany` + `tx.courseEnrollment.upsert` in one `$transaction`).
    - `analytics-service/stripe.webhook.ts:94-120`: **No** — creates a `Payment` row with no `courseId` and performs **zero enrollment**.

### Actual Idempotency Level Achieved

| Guarantee Tier | Achieved? | Explanation |
|---|---|---|
| **Process-level serialization** | **YES** (same `providerOrderId` in one process) | `withSerializedOrderKey` Map queue. |
| **Cross-process serialization** | **PARTIAL** | `pg_advisory_xact_lock` works only for identical `providerOrderId` within one service (`stripe:` vs `pay:` differ; `cs_...` vs `pi_...` differ). |
| **Transactional protection** | **PARTIAL** | Atomic payment+enrollment in `course-service`; no enrollment in `analytics-service`; failure branch in `course-service` skips advisory lock. |
| **Database uniqueness guarantees** | **NO** | No `@unique` on `Payment.providerOrderId` and no `WebhookEvent(eventId @unique)` table. |
| **Exactly-once guarantees** | **NO** | Cannot be claimed without DB uniqueness, unified `payment_intent` keying, and event deduplication. |

---

## 3. Paymob & Fawry Verification Audit

- **Repository Search for Official Paymob Specification:** **NONE FOUND.** Only internal audit/design documents reference Paymob. **Official Paymob specification compliance remains NOT INDEPENDENTLY VERIFIED.**
- **Paymob (`services/course-service/src/services/payment/paymob.provider.ts`):**
  - Implemented: Fail-closed missing `PAYMOB_HMAC_SECRET` (`L99-102`), 20-field lexicographical concatenation (`L116-132`), `obj.order.id` extraction (`L128-130`), HMAC-SHA512 lowercase hex + length check + `crypto.timingSafeEqual` (`L134-143`).
  - **Defects:**
    1. `payment.controller.ts:97-98` maps `x-paymob-hmac` header into `payload.signature`, but `paymob.provider.ts:104` only reads `payload?.hmac`.
    2. `paymob.provider.ts:148` extracts `payload.obj?.order?.id`, which returns `''` if `obj.order` is a primitive numeric/string ID.
    3. `paymob.provider.ts:146` checks only `payload.obj?.success === true` — ignores `pending === false`, `is_voided === false`, `is_refunded === false`, `error_occured === false`, and `integration_id`.
    4. No callback timestamp / replay freshness window validation.
- **Fawry (`services/course-service/src/services/payment/fawry.provider.ts:82-110`):**
  - Fail-closed missing secret + `timingSafeEqual` implemented, but lacks `.toLowerCase()` normalization on `providedSig`, lacks undefined-field guards in hash concatenation (`L104`), and has no official Fawry spec in repo.

---

## 4. Monetary Precision & Activation Readiness

- **Storage Type:** `Payment.amount` (`schema.prisma:425`) and `Course.price` (`L269`) are `Float` (PostgreSQL `DOUBLE PRECISION`), not `Int` minor units or `@db.Decimal(12, 2)`.
- **Rounding & Precision:** `Math.round(amount * 100)` (`payment.controller.ts:143-144`) does not reject invalid fractional precision (>2 decimal places) and is vulnerable to IEEE-754 drift (e.g., `1.005 * 100 === 100.49999999999999` -> `100`).
- **Overpayment & Currency:** `paidMinor < expectedMinor` (`L150`) silently accepts overpayments without reconciliation; missing `verification.currency` fails open to `expectedCurrency` (`L142`).

### Payment Safety Classification by Environment
- **Local mocked testing:** **SAFE** (with synthetic keys and mocked/isolated DB).
- **Staging simulation:** **NOT SAFE YET** (fix split Stripe identifiers, null `course.institutionId` fail-open, `institutionId` on `Payment.create`, missing `currency` fail-open, and Paymob state flags first).
- **Real payment activation:** **STRICTLY NOT SAFE / BLOCKED** (requires Phase 2 DB `@unique`, `WebhookEvent` deduplication table, `Decimal(12,2)` / minor-unit integer migration, authoritative Paymob/Fawry spec verification, and unified Stripe webhook ownership).
