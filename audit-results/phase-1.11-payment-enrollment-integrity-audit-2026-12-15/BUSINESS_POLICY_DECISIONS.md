# Refund, Void, and Access Business Policy Decisions (Phase 1.11)

This document separates **confirmed technical defects** from **unresolved business policy decisions** that require explicit Product Owner approval before implementation. Do not invent product policy.

---

## 1. Decisions Requiring Explicit Product Owner Approval

| Decision ID | Policy Question | Technical Options | Impact on Schema & Code |
|---|---|---|---|
| **POL-01** | **Does a full refund revoke `CourseEnrollment` immediately?** | A) Immediate revocation (mark enrollment `REVOKED` or delete).<br>B) Soft-lock access while preserving academic history (`AssessmentAttempt`, `Submission`, `VideoProgress`).<br>C) Manual manager review before revocation. | Option B (`status: 'REVOKED'` + `revokedAt`) avoids cascading loss of exam/homework history while blocking `checkUserEnrollment`. |
| **POL-02** | **Are partial refunds supported?** | A) Reject/flag partial refunds for manual manager action (no automatic revocation).<br>B) Support `PARTIALLY_REFUNDED` status and retain access until 100% refunded.<br>C) Revoke access on any refund > 0. | Requires `PARTIALLY_REFUNDED` enum value and `refundedAmount` tracking if Option B is chosen. |
| **POL-03** | **Does voiding an uncaptured authorization change enrollment?** | A) Uncaptured authorizations never grant enrollment, so voiding transitions `PENDING`/`AUTHORIZED -> VOIDED` with no enrollment impact (Recommended).<br>B) Any other rule. | Cleanly closes stale `PENDING` rows so students can retry payment. |
| **POL-04** | **Does an already-consumed course (>X% watched or exam taken) remain accessible after refund, or are refunds blocked?** | A) Platform policy governs refund eligibility externally; once provider issues refund, platform revokes access regardless of consumption.<br>B) Flag refunded consumed courses for Manager review instead of auto-revoking. | Affects webhook handler behavior on `charge.refunded` / `is_refunded`. |
| **POL-05** | **Can Primary Managers / Admins manually restore or grant access (e.g., after dispute resolution or offline settlement)?** | A) Yes — explicit Manager-only endpoint creating an audited `CourseEnrollment` or clearing `revokedAt` (with mandatory reason + `FinancialAuditEvent`).<br>B) No — enrollment strictly tied to settled financial records. | Requires explicit audit trail and role enforcement (`PRIMARY_MANAGER` only). |
| **POL-06** | **Must online payment completions and refunds post immutable entries into the Institutional Accounting Core?** | A) **Yes (Unified Ledger):** Online payments post `Collection` / `BankTransaction` / `FinancialAuditEvent`; refunds post immutable reversal entries (matching existing dual-control / immutability rules).<br>B) **No (Separate Legacy Table):** Keep online `Payment` isolated or retire online gateways completely (recall earlier business decision: no Stripe/Paymob/online gateway dependency for center operations). | Determines whether online gateways are fixed and integrated into Accounting Core, or formally disabled/feature-flagged off. |
| **POL-07** | **Should `POST /api/courses/:id/enroll` remain allowed ONLY for free courses (`course.price === 0`), or also for center students settled via Accounting Core?** | A) Free courses (`price === 0`) only; paid courses require `COMPLETED` payment or Accounting Core settlement.<br>B) Manager/Teacher manual enrollment for center students + online payment for online students. | Directly fixes `PAY-02` without breaking legitimate center-student workflows. |

---

## 2. Clear Separation: Technical Defects vs. Policy Decisions

- **Pure Technical Defects (Fix regardless of policy):**
  - `PAY-01`: `include: { course: true }` Prisma runtime crash in `payment.controller.ts:154`.
  - `PAY-02`: Free-enrollment bypass on paid courses in `course.controller.ts:345-394`.
  - `PAY-03`: `analytics-service` ignoring `payment_intent.succeeded` & dual Stripe webhook split.
  - `PAY-05`: `GET /api/assessments` unenrolled question leak & `validateEnrollment` fail-open `catch`.
  - `PAY-06`: `stripe.webhook.ts` fail-open missing currency, missing `courseId`, rate-limiter before webhook.
  - `PAY-07`: Paymob unchecked `fetch` (`"undefined"` order ID), Fawry `merchantRefNum` vs `fawryRefNumber` mismatch, Stripe `amount` vs `amount_received`.
  - `PAY-08`: Orphaned provider intents & `createPayment` vs webhook race.
  - `PAY-09`: Missing DB `@unique`, `Float` amounts, missing `WebhookEvent` table.
- **Policy-Gated Decisions (Require Owner Approval before coding):** `POL-01` through `POL-07` above.
