# Phase 2.6.3A — Final Financial Ledger Consistency & Concurrency Source Remediation Report

**Project:** OX-DIGITAL Education  
**Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Branch / HEAD:** `main` @ `1a0f96525a066ecf8e5cc7e9f801b07c225574e7` (unchanged; zero Git mutations)  
**Date:** 2026-12-23  
**Final Status:** **`ACCEPTED WITH LIMITATIONS`** *(independently verified by a separate read-only Adversarial Reviewer)*

---

## 1. Executive Summary

Phase 2.6.3A remediated all 10 source-level financial ledger consistency (`L-01..L-04`) and concurrency (`H-2.1..H-2.6`) findings identified in Phase 2.6.2 while strictly honoring all safety boundaries:
- **Zero** Prisma schema changes (`packages/database/prisma/schema.prisma` SHA-256 unchanged: `2F1606704AB09E2DB0E72F1833DCF05E875E39454BE941C7771A8F3972A0DAFA`).
- **Zero** database writes, migrations, `prisma db push`, SQL DDL/DML, or `.env` modifications.
- **Zero** Git mutations (`HEAD` unchanged at `1a0f96525a066ecf8e5cc7e9f801b07c225574e7`).
- **Zero** external payment provider calls or Google Drive configuration changes.
- All 8 owner-approved business policies (1 branch, 1 teacher, 1 cashbox, manual institutional collections, strict SoD) preserved intact.

## 2. Per-Finding Classification

| Finding | Title | Classification | Primary Remediated Files |
|---|---|---|---|
| **L-01** | BRD Cancellation Mirrored Collection Consistency | **VERIFIED CLOSED** | `brdSubscription.service.ts` |
| **L-02** | Cross-Flow Activation Guard (`approveCollection`) | **VERIFIED CLOSED** | `collections.controller.ts` |
| **L-03** | Pending Collection Reporting & Receipts | **PARTIALLY CLOSED** *(app-layer complete; `S-02` `BLOCKED BY SCHEMA APPROVAL`)* | `collections.controller.ts`, `brdSubscription.service.ts`, `reports.controller.ts`, `receipts.controller.ts`, `receiptPdf.service.ts` |
| **L-04** | Cashbox Non-Negative Balance Floor | **VERIFIED CLOSED** | `brdSubscription.service.ts`, `collections.controller.ts` |
| **H-2.1** | Idempotency Before Receipt Counter Allocation | **VERIFIED CLOSED** | `collections.controller.ts`, `brdSubscription.service.ts` |
| **H-2.2** | Receipt Identifier Collisions (`Math.random()` removed) | **VERIFIED CLOSED** | `collections.controller.ts` |
| **H-2.3** | Reversal Parent-Collection Locking | **VERIFIED CLOSED** | `collections.controller.ts` |
| **H-2.4** | Advisory Lock Connection Safety | **VERIFIED CLOSED** | `brdDailyLock.scheduler.ts`, `monthlyFeeRestriction.scheduler.ts` |
| **H-2.5** | Cashbox Reconciliation TOCTOU | **VERIFIED CLOSED** | `cashbox.controller.ts` |
| **H-2.6** | Payment Provider Order Uniqueness | **PARTIALLY CLOSED** *(app-layer complete; `S-03` `BLOCKED BY SCHEMA APPROVAL`)* | `payment.controller.ts` |

## 3. Separate 10-Axis Assessment (Section 18)

| # | Assessment Axis | Verdict | Evidence & Remaining Limitations |
|---|---|---|---|
| 1 | **BRD & Institutional Ledger Consistency** | **VERIFIED CLOSED** | `reviewBrdPaymentCancellation` reverses mirrored `[BRD_PAYMENT:<id>]` `Collection`, active allocations, and Cashbox (only when `CONFIRMED && CASH`), preserving original records. |
| 2 | **Student Activation Correctness** | **VERIFIED CLOSED** | `approveCollection` rejects mirrored BRD collections (`409 BRD_APPROVAL_REQUIRED`); activation runs only after canonical approval + all overdue obligations cleared. |
| 3 | **Cashbox Integrity** | **VERIFIED CLOSED** | Accountant collections defer Cashbox credit until Primary Manager approval; reversals & cancellations enforce atomic `currentBalance: { gte: amount }` floor (`409 INSUFFICIENT_CASHBOX_BALANCE`) and skip debit if credit was deferred. |
| 4 | **Reversal Correctness** | **VERIFIED CLOSED** | `reviewReversal` acquires `pg_advisory_xact_lock` on parent Collection, atomically claims `PENDING_APPROVAL` adjustment, and enforces Cashbox floor + SoD. |
| 5 | **Receipt & Reporting Correctness** | **PARTIALLY CLOSED** | Summary/income reports exclude pending collections; JSON/HTML/PDF receipts show pending-approval status; Accountant `createCollection` no longer persists immutable PDFs. Residual `listCollections` direct `status: 'COLLECTED'` filter requires `S-02` (`CollectionStatus.PENDING_APPROVAL`). |
| 6 | **Idempotency** | **VERIFIED CLOSED** | Both `createCollection` and `recordSubscriptionPayment` check `idempotencyKey` + SHA-256 `requestHash` (`409 IDEMPOTENCY_KEY_PAYLOAD_MISMATCH`) under `pg_advisory_xact_lock` BEFORE receipt allocation or month mutations. |
| 7 | **Source-Level Concurrency Safety** | **VERIFIED CLOSED** | Transaction-scoped `pg_advisory_xact_lock` / `pg_try_advisory_xact_lock` used consistently across collections, reversals, reconciliations, and both schedulers; zero pooled session-lock leaks. |
| 8 | **Database-Level Concurrency Safety** | **NOT TESTED (PROHIBITED IN 2.6.3A)** | Mocked concurrency tests prove orchestration logic only; real PostgreSQL multi-connection concurrency testing requires separate owner authorization against an isolated disposable DB. |
| 9 | **Provider-Order Uniqueness** | **PARTIALLY CLOSED** | `payment.controller.ts` normalizes empty `providerOrderId` to `null` and scopes PAID, REFUNDED, and FAILED webhook lookups by `provider`. DB-level `@@unique([provider, providerOrderId])` (`S-03`) remains `BLOCKED BY SCHEMA APPROVAL`. |
| 10 | **Overall Financial Security** | **ACCEPTED WITH LIMITATIONS** | All source-level ledger & concurrency gaps are closed and independently verified; full commercial financial readiness still requires owner-approved `S-02`/`S-03` schema migrations and real PostgreSQL concurrency verification. |

## 4. Verification Summary

- `services/user-service`: `npx tsc --noEmit` -> **0 errors**
- `services/course-service`: `npx tsc --noEmit` -> **0 errors**
- `services/analytics-service`: `npx tsc --noEmit` -> **0 errors**
- `services/user-service/test/phase2_6_3a_ledger_and_concurrency.test.ts` -> **6/6 PASSED**
- `services/user-service/test/phase2_6_1_financial_governance.test.ts` -> **4/4 PASSED**
- `services/course-service/phase2_6_1_financial_security.test.ts` -> **5/5 PASSED**
- `services/course-service/phase2_4_3_video_url_exposure.test.ts` -> **6/6 PASSED**

## 5. Stop Gate

Execution has stopped per Section 19. No schema edits, migrations, real PostgreSQL concurrency writes, or Phase 2.7 actions were performed. Waiting for explicit owner approval before any next phase.
