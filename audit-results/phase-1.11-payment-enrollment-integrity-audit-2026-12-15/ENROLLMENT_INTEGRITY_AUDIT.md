# Enrollment Integrity Audit & 16-Scenario Verification Matrix (Phase 1.11)

---

## 1. Complete `CourseEnrollment` Creation, Access, and Revocation Inventory

### Creation Sites (4 total in `services/`)
1. **`services/course-service/src/controllers/course.controller.ts:345-394` (`POST /api/courses/:id/enroll`):**
   - **CRITICAL DEFECT (`PAY-02`):** Enrolls any same-institution student into **ANY PAID COURSE (`course.price > 0`) for FREE** without checking `Payment`. Frontend calls this endpoint directly (`apps/frontend/src/app/services/course.service.ts:63`).
2. **`services/course-service/src/controllers/assessment.controller.ts:84-101` (`validateEnrollment`):**
   - Auto-enrolls on free courses (`course.price === 0 || !course.price`), **BUT** omits `course.status === 'PUBLISHED'`, `deletedAt === null`, and academic-level checks, and has a **fail-open `catch (e) { return null; }`** (`lines 98-100`).
3. **`services/course-service/src/controllers/payment.controller.ts:174, 228` (`handleWebhook`):**
   - **CRITICAL DEFECT (`PAY-01`):** Unreachable in real Prisma runtime due to `include: { course: true }` crash at `line 154`.
4. **`services/analytics-service/src/controllers/stripe.webhook.ts:151, 161` (`stripeWebhook`):**
   - Only runs on `checkout.session.completed` for pre-existing `Payment` rows with `courseId`; never runs on `payment_intent.succeeded` or newly created `Payment` rows.

### Access Check Gaps
- **`services/course-service/src/utils/enrollment.ts:52-158` (`checkUserEnrollment`):** Properly enforces DB-authoritative account state, institution match, `course.status === 'PUBLISHED'`, teacher-scoped financial access (`isTeacherScopedStudentAccessAllowed`), and `CourseEnrollment` existence.
- **BYPASS (`PAY-05`):** `GET /api/assessments` (`services/course-service/src/controllers/assessment.controller.ts:199-263`) does **NOT** filter by `CourseEnrollment` or `course.status === 'PUBLISHED'` / `deletedAt: null` — leaking assessment questions for unenrolled paid courses and drafts.
- **REVOCATION:** Zero `CourseEnrollment.delete` or suspension paths exist anywhere in the repository.

---

## 2. Mandatory 16-Scenario Evaluation

| # | Scenario | Observed Actual Behavior | Classification | Evidence |
|---|---|---|---|---|
| 1 | Payment completed, enrollment succeeds | **FAILS in `course-service`** (`PrismaClientValidationError` on `include: { course: true }`); **FAILS in `analytics-service`** for `payment_intent.succeeded`; only works in mocked unit tests or `analytics-service` `checkout.session.completed` with pre-existing `PENDING` row. | **BROKEN (Live)** / Mock-only PASS | `payment.controller.ts:154`, `stripe.webhook.ts:103, 264`, `schema.prisma:420-444` |
| 2 | Payment completed, enrollment creation fails | Inside `$transaction`, DB rollback reverts `COMPLETED` back to `PENDING` (atomic within one DB tx), returning HTTP `500` so provider retries. However, if `COMPLETED` was committed without enrollment (e.g., `stripe.webhook.ts:179`), student stays unenrolled. | **PARTIAL** | `payment.controller.ts:148-242`, `stripe.webhook.ts:131-192` |
| 3 | Enrollment recovery after transient failure | **Opportunistic only** — requires provider to redeliver a duplicate webhook. No outbox, no reconciliation job, no admin recovery endpoint. Fails completely if `courseId` is null (`stripe.webhook.ts:179`). | **NON-DURABLE** | `payment.controller.ts:172-189`, `stripe.webhook.ts:160-166` |
| 4 | Duplicate success webhook | Idempotent via `status === 'COMPLETED'` check + `courseEnrollment.upsert` (`@@unique([studentId, courseId])`), once `PAY-01` is fixed. No `WebhookEvent` table for durable event-ID dedup. | **PARTIAL (Mock-verified)** | `payment.controller.ts:172-189`, `stripe.webhook.ts:160-168` |
| 5 | Duplicate failure webhook | Idempotent (`updateMany` guarded by `status: 'PENDING'`). In `analytics-service`, if no row existed, second `payment_failed` finds existing `FAILED` row and no-ops (subject to lack of `@unique` on `providerOrderId`). | **PARTIAL (Mock-verified)** | `payment.controller.ts:260`, `stripe.webhook.ts:220-228` |
| 6 | Failure webhook arrives after success | Protected: `status: 'PENDING'` guard prevents downgrading `COMPLETED -> FAILED`. | **PASS (Mock-verified)** | `payment.controller.ts:261`, `stripe.webhook.ts:221-226`, `phase1_6_stripe_concurrency.test.ts:123` |
| 7 | Success webhook arrives after failure | Rejected: `payment.status !== 'PENDING'` returns no-op HTTP `200` (never resurrects `FAILED`). Risk: if a transient Paymob integration mismatch marked `FAILED`, legitimate capture is lost. | **PARTIAL** | `payment.controller.ts:190`, `stripe.webhook.ts:167` |
| 8 | Authorized but uncaptured payment | Paymob `is_auth` returns `AUTHORIZED`; Stripe unpaid checkout returns `PENDING`; neither marks `COMPLETED` or enrolls. **Gap:** Stripe `payment_intent.amount_capturable_updated` is unhandled. | **PARTIAL (Mock-verified)** | `paymob.provider.ts:184, 197`, `stripe.provider.ts:109`, `payment.controller.ts:248` |
| 9 | Refunded payment after enrollment | **BROKEN:** `payment.controller.ts:248` ignores `REFUNDED` with HTTP `200`; Stripe `charge.refunded` is unhandled; `Payment.status` stays `COMPLETED`; student retains access forever. | **FAIL (`PAY-04`)** | `payment.controller.ts:248-250`, `stripe.provider.ts:143`, `stripe.webhook.ts:264` |
| 10 | Voided payment after enrollment | **BROKEN:** `VOIDED` is ignored with HTTP `200`; `payment_intent.canceled` is unhandled; `Payment.status` unchanged; enrollment untouched. | **FAIL (`PAY-04`)** | `payment.controller.ts:248-250`, `paymob.provider.ts:189` |
| 11 | Wrong amount or currency | `course-service` uses `parseExactMinorUnits` + non-empty currency check (blocks under/overpayment). **`analytics-service` FAILS OPEN when `session.currency === undefined`** (`stripe.webhook.ts:123, 142`). Fawry uses raw float comparison. | **PARTIAL (`PAY-06`, `PAY-07`)** | `payment.controller.ts:196-216`, `stripe.webhook.ts:123, 140-146` |
| 12 | Wrong institution or mismatched course | `createPayment` checks `course.institutionId === callerInstitutionId`. `course-service` webhook intended to check `payment.course.institutionId` (broken by `PAY-01`). **`analytics-service` NEVER checks `course.institutionId` on `PENDING` updates.** | **FAIL (`PAY-01`, `PAY-06`)** | `payment.controller.ts:47, 165`, `stripe.webhook.ts:138-158` |
| 13 | Duplicate `providerOrderId` | **NO DB `@unique` constraint** (`schema.prisma:440`). `findFirst` returns arbitrary row if duplicates exist; `analytics-service` vs `createPayment` race can insert duplicate rows. | **FAIL (`PAY-09`)** | `schema.prisma:433, 440` |
| 14 | Two concurrent webhook deliveries | Serialized per-order via `pg_advisory_xact_lock` (and in-process map in `analytics-service`). **Gaps:** No `@unique` safety net, lock key uses single ID instead of all `lookupIds` (`cs_` vs `pi_`), and `createPayment` does not acquire the lock. | **PARTIAL** | `payment.controller.ts:146-151`, `stripe.webhook.ts:19-36, 128-134` |
| 15 | Contradictory provider verification fields | Providers currently set `success = (paymentState === 'PAID')`, but `payment.controller.ts:142` only checks `if (verification.success)` without enforcing `verification.paymentState === 'PAID'`. | **PARTIAL** | `payment.controller.ts:142`, `paymob.provider.ts:206`, `fawry.provider.ts:154` |
| 16 | Provider succeeds, local `Payment` persistence fails | **BROKEN (`PAY-08`):** `createPayment` calls external provider BEFORE `db.payment.create`. DB failure leaves orphaned external intent; webhook arrives at `course-service`, finds no row, returns HTTP `200`, and permanently drops the paid order! | **FAIL (`PAY-08`)** | `payment.controller.ts:68-90, 157-159` |
