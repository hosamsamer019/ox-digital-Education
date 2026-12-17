# Payment Lifecycle Map & Cross-Service Execution Paths (Phase 1.11)

**Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Git Baseline:** `main` @ `596513b64e7ee6c135cb331f0e43a3af77283865`

---

## 1. End-to-End Architecture Inventory

OX-DIGITAL Education currently contains **three completely disconnected financial subsystems** and **two competing online webhook entry points**:

| Subsystem | Service(s) | Primary Tables | Integration with Online `Payment` |
|---|---|---|---|
| **Legacy Online Payment Gateway** | `course-service` (port 4004) + `analytics-service` (port 4005) | `Payment`, `CourseEnrollment` | Owns `Payment` table |
| **Institutional Accounting Core** | `user-service` (`src/controllers/accounting/*`) | `Collection`, `StudentObligation`, `CashboxTransaction`, `StudentFinancialAccount`, `FinancialAuditEvent` | **ZERO integration** (no reads or writes to `Payment`) |
| **BRD Subscriptions** | `user-service` (`brdSubscription.controller.ts` / `.service.ts`) | `SubscriptionPayment`, `StudentTeacher`, `StudentGroup` | **ZERO integration** (isolated table) |

---

## 2. Payment Creation Path (`course-service`)

- **Route:** `POST /api/payments/create` (`services/course-service/src/routes/payment.routes.ts:8`, middleware: `verifyToken` only — no role check).
- **Controller:** `createPayment` (`services/course-service/src/controllers/payment.controller.ts:24-101`).
- **Execution Trace:**
  1. Reads `{ provider, courseId, amount: clientAmount }` from `req.body` and `userId` from `req.user`.
  2. Derives `callerInstitutionId` from `req.tenantContext?.institutionId || req.user?.institutionId` (fail-closed `403` if missing).
  3. Fetches `Course` by `id` (`line 42`). Checks `!course.institutionId || course.institutionId !== callerInstitutionId` (`line 47`).
     - **GAP:** Does NOT check `course.status === 'PUBLISHED'`, `course.deletedAt === null`, student role, academic-level match, existing `CourseEnrollment`, or existing `PENDING`/`COMPLETED` `Payment`.
  4. Validates `course.price` via `parseExactMinorUnits` (`lines 51-55`). Rejects client-supplied `amount` mismatch (`lines 58-63`).
  5. Calls external `provider.createPaymentIntent({ amount, currency: 'EGP', userId, courseId, customerEmail, customerName })` (`lines 68-75`).
     - **GAP:** No idempotency key passed; no `institutionId` passed to Stripe metadata; Paymob/Fawry do not check `res.ok`.
  6. Persists local `Payment` row (`status: 'PENDING'`, `provider: providerName`, `providerOrderId: intent.providerOrderId`) **AFTER** external intent creation (`lines 78-90`).
     - **GAP:** If DB write fails, external intent is orphaned and never canceled. If webhook arrives before DB commit, `course-service` drops it with HTTP `200`.

---

## 3. Webhook Ingestion Paths (Dual Competing Endpoints)

### Path A: `course-service` — `POST /api/payments/webhook/:provider`
- **Middleware (`services/course-service/src/index.ts:36-40`):** Global `express.json({ verify: (req, _res, buf) => { req.rawBody = buf; } })`.
  - Captures `rawBody` ONLY for `application/json` payloads.
- **Route (`payment.routes.ts:13`):** Unauthenticated `handleWebhook`.
- **Controller (`payment.controller.ts:107-273`):**
  1. `getPaymentProvider(providerName)` (case-sensitive: `'paymob' | 'fawry' | 'stripe'`).
  2. Calls `provider.verifyPayment(payload)`. Requires `verification.signatureValid === true`.
  3. **Success branch (`lines 142-244`):**
     - Checks `if (verification.success)` (does NOT defensively re-check `paymentState === 'PAID'`).
     - Opens `db.$transaction` and acquires `pg_advisory_xact_lock(hashtext(lockKey))` (`stripe-pay:` or `pay:`).
     - **FATAL CRASH (`lines 152-155`):** `tx.payment.findFirst({ where: { providerOrderId }, include: { course: true } })` — `model Payment` has NO `course` relation in `schema.prisma:420-444` → throws `PrismaClientValidationError` → HTTP `500`.
     - If not crashed: checks provider match, course institution match, `COMPLETED` retry recovery (`courseEnrollment.upsert`), exact minor-unit amount & currency match, transitions `PENDING -> COMPLETED`, and upserts `CourseEnrollment`.
  4. **Non-success branch (`lines 245-268`):**
     - Only transitions `PENDING -> FAILED` when `verification.paymentState === 'FAILED'`.
     - Ignores `PENDING`, `AUTHORIZED`, `REFUNDED`, `VOIDED`, `UNKNOWN` with HTTP `200`.
     - **GAP (`lines 260-263`):** `updateMany` does NOT filter by `provider`.

### Path B: `analytics-service` — `POST /api/analytics/stripe/webhook`
- **Middleware (`services/analytics-service/src/index.ts:20-29`):**
  - `express.raw({ type: 'application/json' })` preserves raw Buffer `req.body`.
  - **GAP (`line 27`):** `app.use(analyticsRateLimiter)` runs BEFORE `/api/analytics`, exposing Stripe webhooks to HTTP `429`.
- **Controller (`services/analytics-service/src/controllers/stripe.webhook.ts:63-272`):**
  1. Validates `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `stripe-signature`, Buffer body, and `stripe.webhooks.constructEvent`.
  2. Handles ONLY:
     - `checkout.session.completed` (`lines 103-195`)
     - `payment_intent.payment_failed` (`lines 197-255`)
     - `customer.subscription.deleted` (log-only placeholder, `lines 257-261`)
  3. **DOES NOT HANDLE:** `payment_intent.succeeded` (what `course-service` actually creates!), `charge.refunded`, `charge.dispute.created`, `payment_intent.canceled`.
  4. Serializes via in-process `withSerializedOrderKey` + PostgreSQL `pg_advisory_xact_lock(hashtext('stripe-pay:' + providerOrderId))`.
  5. **GAPS:**
     - Fails open if `session.currency === undefined` (`lines 123, 142`).
     - Does not check `existing.provider`, `existing.userId`, or `course.institutionId` on `PENDING -> COMPLETED`.
     - On new `Payment` creation (`lines 179-190`), writes `provider: 'STRIPE'` (uppercase), omits `courseId` and `branchId`, and NEVER creates `CourseEnrollment`.

---

## 4. Complete Repository-Wide `Payment` & `CourseEnrollment` Mutation Map

### All `Payment` Writes (`services/`)
1. `services/course-service/src/controllers/payment.controller.ts:78` — `create` (`PENDING`)
2. `services/course-service/src/controllers/payment.controller.ts:166, 211, 260` — `updateMany` (`PENDING -> FAILED`)
3. `services/course-service/src/controllers/payment.controller.ts:218` — `updateMany` (`PENDING -> COMPLETED`)
4. `services/analytics-service/src/controllers/stripe.webhook.ts:144, 222` — `updateMany` (`PENDING -> FAILED`)
5. `services/analytics-service/src/controllers/stripe.webhook.ts:147` — `updateMany` (`PENDING -> COMPLETED`)
6. `services/analytics-service/src/controllers/stripe.webhook.ts:179` — `create` (`COMPLETED`)
7. `services/analytics-service/src/controllers/stripe.webhook.ts:239` — `create` (`FAILED`)
*(Zero writes to `PROCESSING` or `REFUNDED` anywhere in the codebase.)*

### All `CourseEnrollment` Writes (`services/`)
1. `services/course-service/src/controllers/course.controller.ts:382` — `create` (**BYPASSES PAYMENT FOR PAID COURSES**)
2. `services/course-service/src/controllers/assessment.controller.ts:94` — `create` (free courses only, missing `PUBLISHED`/`deletedAt` check, fail-open `catch`)
3. `services/course-service/src/controllers/payment.controller.ts:174, 228` — `upsert` (unreachable on real Prisma due to `PAY-01`)
4. `services/analytics-service/src/controllers/stripe.webhook.ts:151, 161` — `upsert` (only on `checkout.session.completed` for pre-existing `Payment` rows with `courseId`)
*(Zero `CourseEnrollment.delete` or revocation writes anywhere in the codebase.)*
