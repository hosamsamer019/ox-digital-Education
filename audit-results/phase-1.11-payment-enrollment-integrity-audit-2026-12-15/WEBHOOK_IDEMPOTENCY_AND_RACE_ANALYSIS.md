# Webhook Idempotency, Concurrency & Cross-Service Race Analysis (Phase 1.11)

---

## 1. Atomicity vs. Application-Level Concurrency Controls

| Mechanism | Where Used | What It Actually Guarantees | What It Does NOT Guarantee |
|---|---|---|---|
| `db.$transaction` | `payment.controller.ts:148`, `stripe.webhook.ts:131` | Atomicity of `Payment` update + `CourseEnrollment.upsert` within a single PostgreSQL transaction. | Does not prevent cross-transaction duplicate `Payment` inserts without `@unique`; does not make external provider calls atomic with DB writes. |
| `pg_advisory_xact_lock(hashtext(lockKey))` | `payment.controller.ts:150, 258`, `stripe.webhook.ts:133, 215` | Serializes concurrent DB transactions using the **exact same `lockKey`** across multiple Node.js instances connected to the same PostgreSQL DB. | Does NOT serialize `cs_...` against `pi_...` when `payment_intent.*` lacks `checkoutSessionId`; does NOT serialize `createPayment` against an early webhook; 32-bit `hashtext` has theoretical hash-collision possibility (harmless wait, not corruption). |
| `inFlightOrderLocks` (`Map`) | `stripe.webhook.ts:19-36` | Serializes concurrent calls within a single `analytics-service` Node.js process (and makes unit tests pass when `$executeRaw` is mocked). | Zero effect across multiple replicas or between `course-service` and `analytics-service`. |
| `courseEnrollment.upsert` | `payment.controller.ts:174, 228`, `stripe.webhook.ts:151, 161` | Backed by DB `@@unique([studentId, courseId])` (`schema.prisma:299`) — genuinely prevents duplicate enrollments. | Only prevents duplicate `CourseEnrollment`; does NOT prevent duplicate `Payment` rows or missing `courseId`. |
| `WebhookEvent` idempotency table | **ABSENT** | N/A | **No durable exactly-once event-ID tracking exists.** Exactly-once delivery CANNOT be claimed. |

---

## 2. Confirmed Race Conditions & Event-Ordering Failures

1. **`createPayment` vs. Fast Webhook Race (`payment.controller.ts:68-90`):**
   - Thread 1 calls `provider.createPaymentIntent()` → succeeds → pauses before `db.payment.create()`.
   - Thread 2 receives provider webhook:
     - If routed to `course-service`: `findFirst` returns `null` → returns HTTP `200` → provider never retries → Thread 1 commits `PENDING` → **paid student stuck in `PENDING` forever**.
     - If routed to `analytics-service`: `findFirst` returns `null` → inserts `COMPLETED` `Payment` with `courseId: null` and NO enrollment → Thread 1 inserts duplicate `PENDING` `Payment` with same `providerOrderId` (allowed because no `@unique`) → **duplicate `Payment` rows + student permanently unenrolled**.
2. **Cross-Service `cs_` vs `pi_` Split-Lock Race (`stripe.webhook.ts` vs `payment.controller.ts`):**
   - `course-service` queries only a single `providerOrderId` (`payment.controller.ts:153`).
   - `analytics-service` queries `lookupIds` (`[pi_..., cs_...]`), but `payment_intent.payment_failed` does not carry `metadata.checkoutSessionId`. If a row was stored with `cs_...`, `payment_intent.payment_failed` locks `stripe-pay:pi_...`, misses the `cs_...` row, and creates a duplicate `FAILED` row.
3. **Cross-Provider `FAILED` Collision (`payment.controller.ts:260-263`):**
   - Success branch checks `payment.provider === providerName` (`line 161`), but the `FAILED` branch runs `updateMany({ where: { providerOrderId, status: 'PENDING' }, data: { status: 'FAILED' } })` with NO `provider` filter.
4. **Concurrent Double-Click on `POST /api/payments/create`:**
   - No check for existing `PENDING` payment or existing `CourseEnrollment`, and no idempotency key → creates multiple external payment intents and multiple `PENDING` rows → risk of double-charging the student.
5. **Rate-Limiter Dropped Webhooks (`analytics-service/src/index.ts:27-29`):**
   - `analyticsRateLimiter` is mounted before `/api/analytics/stripe/webhook`; burst webhook traffic can receive HTTP `429`, delaying or dropping Stripe delivery.
6. **Non-Durable Enrollment Recovery:**
   - Recovery (`payment.controller.ts:172-189`, `stripe.webhook.ts:160-166`) is strictly opportunistic (depends on provider redelivery). No durable outbox, cron reconciliation, or manual admin reconciliation tool exists.
