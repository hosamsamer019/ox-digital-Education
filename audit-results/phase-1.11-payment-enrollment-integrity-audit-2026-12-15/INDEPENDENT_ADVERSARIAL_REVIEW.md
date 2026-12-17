# Independent Adversarial Review & Master Findings Register (Phase 1.11)

**Reviewer:** Independent Read-Only Adversarial Subagent (`Phase 1.11 Independent Adversarial Reviewer`, read-only `research` agent).  
**Scope:** Full repository (`services/`, `packages/`, `apps/`) independent trace of all `Payment` and `CourseEnrollment` paths, challenging primary audit hypotheses.

---

## 1. Master Findings Register (Structured Format)

### `PAY-01` — Fatal Prisma Runtime Crash on Every `course-service` Webhook (`CRITICAL`)
- **Files & Lines:** `services/course-service/src/controllers/payment.controller.ts:152-155`, `packages/database/prisma/schema.prisma:420-444`
- **Scenario:** Any verified successful Stripe, Paymob, or Fawry webhook hits `POST /api/payments/webhook/:provider`. `tx.payment.findFirst({ where: { providerOrderId }, include: { course: true } })` executes against real Prisma Client.
- **Impact:** Throws `PrismaClientValidationError: Unknown field 'course' for include statement on model 'Payment'` → HTTP `500`. 100% of live webhooks fail; zero payments complete; zero students enroll.
- **Existing Mitigation:** None (masked by `(db as any)` cast and mocked `findFirst` in Vitest).
- **Required Remediation:** Either query `tx.course.findUnique({ where: { id: payment.courseId } })` separately (source-only fix) AND/OR add `course Course? @relation(...)` in Phase 2A schema, and remove `(db as any)` casts.
- **Prerequisites:** Source fix (immediate) + Phase 2A schema FK (recommended).
- **Test Evidence:** Confirmed by static schema + code inspection; mocked Vitest tests (`phase1_10_security_closure.test.ts:233-237`) did NOT catch it.

### `PAY-02` — Free Enrollment Bypass on All Paid Courses (`CRITICAL`)
- **Files & Lines:** `services/course-service/src/controllers/course.controller.ts:345-394`, `apps/frontend/src/app/services/course.service.ts:62-63`
- **Scenario:** Any authenticated student in the same institution with matching academic level calls `POST /api/courses/:id/enroll` for a paid course (`course.price > 0`).
- **Impact:** Unconditionally creates `CourseEnrollment` (`lines 382-387`) without checking `course.price` or any `COMPLETED` `Payment`, granting full access to videos, lessons, exams, homework, assessments, and private assets for free.
- **Existing Mitigation:** Institution + academic level + published checks only; zero payment check.
- **Required Remediation:** Restrict self-enrollment on `POST /api/courses/:id/enroll` to `course.price === 0` (or verify settled `COMPLETED` payment / Accounting Core entitlement per `POL-07`).
- **Prerequisites:** Source fix + Business Policy `POL-07`.
- **Test Evidence:** Static inspection (`course.controller.ts:379-387` literally comments `// Note: For paid courses, payment logic would go here.`).

### `PAY-03` — Dual Stripe Webhook Architecture Mismatch (`CRITICAL`)
- **Files & Lines:** `services/course-service/src/services/payment/stripe.provider.ts:43-58`, `services/analytics-service/src/controllers/stripe.webhook.ts:102-265`, `services/course-service/src/controllers/payment.controller.ts:153`
- **Scenario:** `course-service` creates a Stripe `PaymentIntent` (`pi_...`) which emits `payment_intent.succeeded`. If routed to `analytics-service`, it hits `default: Unhandled event` (`line 264`). If routed to `course-service`, it crashes due to `PAY-01`. Also `cs_` vs `pi_` `lookupIds` are inconsistent across services.
- **Impact:** Neither endpoint can complete a real `course-service` Stripe payment end-to-end.
- **Existing Mitigation:** None.
- **Required Remediation:** Consolidate to ONE authoritative Stripe webhook endpoint handling `payment_intent.succeeded`, `checkout.session.completed`, `payment_intent.payment_failed`, `charge.refunded`, and `payment_intent.canceled`.
- **Prerequisites:** Source/architecture fix + real Stripe CLI/sandbox validation.

### `PAY-04` — Refund & Void Events Completely Unhandled (`CRITICAL`)
- **Files & Lines:** `services/course-service/src/controllers/payment.controller.ts:248-250`, `services/course-service/src/services/payment/stripe.provider.ts:143-149`, `services/analytics-service/src/controllers/stripe.webhook.ts:263-265`, `packages/database/prisma/schema.prisma:790-796`
- **Scenario:** A completed payment is refunded (`charge.refunded`, Paymob `is_refunded: true`, Fawry `REFUNDED`) or voided (`payment_intent.canceled`, Paymob `is_voided: true`).
- **Impact:** Webhook returns HTTP `200` with zero DB update; `Payment.status` stays `COMPLETED` forever (inflating revenue in `analytics.controller.ts:137`); student retains full course access indefinitely.
- **Existing Mitigation:** None.
- **Required Remediation:** Implement refund/void state transitions and enrollment revocation according to approved business policy (`POL-01`..`POL-06`).
- **Prerequisites:** Business Policy Approval (`POL-01`..`POL-06`) + Phase 2A schema (`VOIDED`, optional `PARTIALLY_REFUNDED` / `CourseEnrollment.revokedAt`).

### `PAY-05` — Unenrolled Assessment Question Leakage & Fail-Open Enrollment Guard (`HIGH`)
- **Files & Lines:** `services/course-service/src/controllers/assessment.controller.ts:84-101, 199-263, 268-316`
- **Scenario:** (1) An unenrolled student calls `GET /api/assessments` and receives full question arrays for paid and draft/archived courses in their institution because `getAllAssessments` never filters by `CourseEnrollment` or `course.status === 'PUBLISHED'`. (2) `validateEnrollment` auto-enrolls on free courses without checking `PUBLISHED`/`deletedAt`/academic level and swallows all DB errors in `catch (e) { return null; }` (fail-open).
- **Impact:** Unauthorized content leakage of paid course assessments and fail-open access on DB errors.
- **Existing Mitigation:** Answer keys (`correctAnswer`) are stripped; teacher-scoped financial access is checked.
- **Required Remediation:** Filter `getAllAssessments` by `CourseEnrollment` + `course.status === 'PUBLISHED'` + `deletedAt: null`; in `validateEnrollment`, check `PUBLISHED`/`deletedAt`, and only ignore Prisma `P2002` (unique violation) instead of swallowing all errors.
- **Prerequisites:** Source fix only.

### `PAY-06` — `analytics-service` `stripe.webhook.ts` Integrity & Rate-Limit Defects (`HIGH`)
- **Files & Lines:** `services/analytics-service/src/controllers/stripe.webhook.ts:123, 138-190, 220-250`, `services/analytics-service/src/index.ts:27-29`, `services/analytics-service/src/controllers/analytics.controller.ts:137-140`
- **Scenario:** (1) `session.currency === undefined` passes `line 123` and bypasses currency comparison at `line 142` (fail-open). (2) New `Payment` creation (`lines 179-190`) omits `courseId`/`branchId` and never creates `CourseEnrollment`. (3) Existing `PENDING` updates never check `existing.provider`, `existing.userId`, or `course.institutionId`. (4) `analyticsRateLimiter` runs before `/api/analytics/stripe/webhook` (`index.ts:27`), risking HTTP `429` on webhook bursts. (5) `analytics.controller.ts:137` filters revenue by `user.institutionId` instead of `Payment.institutionId`.
- **Impact:** Currency bypass, permanently unenrolled paid students, cross-institution mismatch, and dropped Stripe webhooks.
- **Existing Mitigation:** Signature check and `pg_advisory_xact_lock` exist.
- **Required Remediation:** Fail closed on missing currency, enforce `course.institutionId`/`existing.provider`, exempt webhook from rate limiter (or apply dedicated webhook limiter), and consolidate Stripe webhook handling.
- **Prerequisites:** Source fix.

### `PAY-07` — Provider-Specific Defects (Paymob, Fawry, Stripe) (`HIGH`)
- **Files & Lines:** `paymob.provider.ts:32-99, 174-188`, `fawry.provider.ts:19, 72-83, 114-157`, `stripe.provider.ts:46-50, 124`, `payment/index.ts:19-25`, `payment.controller.ts:142, 260-263`
- **Scenario:** (1) Paymob never checks `res.ok` on 3 `fetch()` calls, storing `providerOrderId: "undefined"` on API errors; wrong `integration_id` returns `paymentState: 'FAILED'` and bricks `PENDING` rows. (2) Fawry stores `data.referenceNumber || merchantRefNum` while `verifyPayment` only returns `fawryRefNumber`; defaults to staging URL; uses float comparison; callback signature formula is unverified against official Fawry V2 docs. (3) Stripe uses `intent.amount` instead of `intent.amount_received` and omits `institutionId` from metadata. (4) `getPaymentProvider` is case-sensitive; `payment.controller.ts:260` omits `provider` filter on `FAILED` updates and `line 142` omits `paymentState === 'PAID'` defense-in-depth check.
- **Impact:** Broken order correlation, false `FAILED` bricking, partial-capture over-crediting, and unverified external gateway signatures.
- **Required Remediation:** Validate `res.ok` and non-empty IDs, align Fawry/Paymob against official merchant specs, use `amount_received`, normalize provider names, and add `provider` filter on `FAILED` branch.
- **Prerequisites:** Source fix + Official Paymob & Fawry Merchant Documentation.

### `PAY-08` — Orphaned Provider Intents, Creation Races & Non-Durable Recovery (`HIGH`)
- **Files & Lines:** `services/course-service/src/controllers/payment.controller.ts:24-101, 157-159, 172-189`, `services/analytics-service/src/controllers/stripe.webhook.ts:160-166`
- **Scenario:** (1) `createPayment` calls external provider BEFORE `db.payment.create()` with no idempotency key and no check for existing `PENDING`/`COMPLETED` payment or `CourseEnrollment`, nor `PUBLISHED`/`deletedAt`/role/academic-level checks. (2) Fast webhook before DB commit is dropped with HTTP `200` by `course-service`, or creates a `courseId: null` duplicate in `analytics-service`. (3) Enrollment recovery only runs opportunistically on webhook redelivery.
- **Impact:** Double-charging, orphaned intents, paid students stuck unenrolled forever, or paying for unpublished/ineligible courses.
- **Required Remediation:** Validate eligibility/duplicates in `createPayment`, persist local `PENDING` intent/idempotency record before or transactionally with provider creation, return `503`/retryable or queue unknown order IDs safely, and add durable reconciliation job/outbox.
- **Prerequisites:** Source fix + Phase 2A schema (`idempotencyKey`, `WebhookEvent`) + background reconciliation worker.

### `PAY-09` — Missing DB Constraints & Disconnection from Accounting Core (`HIGH / DEFERRED TO PHASE 2A`)
- **Files & Lines:** `packages/database/prisma/schema.prisma:269, 420-444, 790-796`, `services/user-service/src/controllers/accounting/*`
- **Scenario:** `Payment.providerOrderId` lacks `@@unique([provider, providerOrderId])`, `Payment.amount` and `Course.price` are `Float`, no `WebhookEvent` table exists, and online `Payment` completions create zero entries in Institutional Accounting Core (`Collection`, `StudentFinancialAccount`, `FinancialAuditEvent`).
- **Impact:** No DB-level exactly-once guarantee, float rounding risk, and split financial truth across services.
- **Required Remediation:** Execute Phase 2A schema migration and implement `POL-06` financial unification.
- **Prerequisites:** Phase 2A Schema Authorization + Business Policy `POL-06`.

---

## 2. Independent Reviewer Disagreements & Nuances (Explicitly Preserved)

The independent adversarial reviewer challenged three preliminary hypotheses and recorded the following disagreements/nuances:
1. **Advisory Lock Namespace (`pay:` vs `stripe-pay:`):** Preliminary suspicion was that `course-service` used `pay:` while `analytics-service` used `stripe-pay:`. The independent reviewer verified `payment.controller.ts:140` actually computes `providerName.toLowerCase() === 'stripe' ? 'stripe-pay:' : 'pay:'`, so both services **do** share `stripe-pay:` for identical canonical IDs. The real lock gap is single-ID vs `lookupIds` (`cs_` vs `pi_`) and lack of locking across `createPayment` → webhook.
2. **`assessment.controller.ts:92-101` (`course.price === 0 || !course.price`):** Confirmed this does **NOT** allow free enrollment in paid courses (`price > 0` returns `'NOT_ENROLLED'`). The actual vulnerabilities here are the fail-open `catch (e) { return null; }`, missing `PUBLISHED`/`deletedAt` check, and missing academic-level check.
3. **Contradictory `success` vs `paymentState`:** Confirmed no current provider emits `{ success: true, paymentState: 'FAILED' }` because all three derive `success` from `paymentState === 'PAID'`. Requiring `verification.success === true && verification.paymentState === 'PAID'` in `payment.controller.ts:142` remains a recommended defense-in-depth hardening.

---

## 3. Independent Final Decisions

- **A. Payment & Enrollment Integrity:** **`NOT ACCEPTED`**
- **B. Local Mock Payment Testing:** **`NOT READY`**
- **C. Real Payment Activation:** **`NOT READY`**
