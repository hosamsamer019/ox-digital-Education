# Approved Business Rules — Preserved Authoritative Baseline (Phase 1.14)

**Confirmation:** All previously approved business and financial rules below have been verified against prior phase reports and repository code/docs. **NONE of these rules were altered, weakened, or reopened in Phase 1.14.**

---

## 1. Institutional Accounting & Payment Collection
| Rule | Authoritative Status | Source / Evidence Reference |
|---|---|---|
| Single authoritative institutional accounting system (`Institutional Accounting Core`) | **APPROVED & PRESERVED** | Phase 1.1/1.2 decisions; `services/user-service/src/controllers/accounting/*`; `schema.prisma:919-1534` |
| Simple, practical teacher & daily-user financial workflows | **APPROVED & PRESERVED** | Phase 1.1/1.2 decisions; `docs/ui-ux/phase-2/batch-6-final-integration/UNIFIED_FINANCIAL_WORKFLOWS.md` |
| Institutional collections manually recorded only (`CASH`, `POS`, `BANK_TRANSFER`, `MIXED`) | **APPROVED & PRESERVED** | `schema.prisma` (`PaymentMethod`, `Collection`, `CollectionTender`); `collections.controller.ts` |
| Online payment gateways NOT activated inside institutional accounting | **APPROVED & PRESERVED** | Phase 1.11/1.13 `BUSINESS_POLICY_DECISION_REGISTER.md`; zero calls from `accounting/*` to `Payment` |
| Preserve existing Stripe, Paymob, Fawry integrations and historical `Payment` records | **APPROVED & PRESERVED** | `services/course-service/src/services/payment/*`; `services/analytics-service/src/controllers/stripe.webhook.ts`; `schema.prisma:420-444` |
| Keep online course-payment processing logically separate from institutional cashbox accounting | **APPROVED & PRESERVED** | `Payment` table remains structurally separate from `Cashbox` and `Collection` |

## 2. Financial Authority & Separation of Duties
| Rule | Authoritative Status | Source / Evidence Reference |
|---|---|---|
| Primary Manager alone approves pricing, discounts, exemptions, refunds, cancellations, and expenses above approval limits | **APPROVED & PRESERVED** | `pricing.controller.ts`; `expenses.controller.ts:280`; `accounting.routes.ts` (`requirePrimaryManager`) |
| Accountant records collections and expenses, prepares requests, and requests corrections | **APPROVED & PRESERVED** | `collections.controller.ts`; `expenses.controller.ts:137`; `docs/ui-ux/phase-2/batch-3-accountant/ACCOUNTANT_PERMISSION_MATRIX.md` |
| Accountant must NEVER approve their own transactions (preparer/approver separation) | **APPROVED & PRESERVED** | `expenses.controller.ts:299-304` (anti-self-approval); `collections.controller.ts` dual-control reversal check |
| System Admin (`ADMIN` without `isPrimaryManager: true`) does not automatically hold Primary Manager financial approval authority | **APPROVED & PRESERVED** | `auth.controller.ts:80-91`; `requirePrimaryManager` middleware |
| No `ASSISTANT` role or extra user account types | **APPROVED & PRESERVED** | `schema.prisma:742-750` (`enum Role` contains exactly 7 roles; no `ASSISTANT`) |

## 3. Cashboxes & Financial Records
| Rule | Authoritative Status | Source / Evidence Reference |
|---|---|---|
| Independent cashboxes per branch; NO inter-branch cash transfers | **APPROVED & PRESERVED** | `schema.prisma:919-947` (`Cashbox.branchId`); `cashbox.controller.ts` |
| Daily cashbox closing (`CashboxReconciliation` unique per `[cashboxId, businessDate]`) | **APPROVED & PRESERVED** | `schema.prisma:986-1013` |
| Original receipts and financial records must NEVER be deleted; corrections require separate audited reversal/adjustment events | **APPROVED & PRESERVED** | `Collection.reversedAt/reversedByUserId/reversalReason`; `FinancialAuditEvent` (`schema.prisma:1277-1298`) |
| Parent financial statements remain strictly read-only | **APPROVED & PRESERVED** | `analytics.controller.ts` (`getParentAnalytics`); `STUDENT_FINANCIAL_PROFILE_PERMISSION_MATRIX.md` |

## 4. Subscriptions, Installments & Teacher Compensation
| Rule | Authoritative Status | Source / Evidence Reference |
|---|---|---|
| Legacy BRD subscriptions are placeholders, not an active billing system | **APPROVED & PRESERVED** | Phase 1.1/1.2/1.14 baseline; `brdSubscription.controller.ts` isolated |
| No installment functionality introduced | **APPROVED & PRESERVED** | Full-payment requirement on new monthly obligations (`Phase 1.2`) |
| Outstanding student debts remain recorded | **APPROVED & PRESERVED** | `StudentObligation` & `StudentFinancialAccount` (`schema.prisma`) |
| Teacher entitlements linked to students who actually paid; payroll controlled by management | **APPROVED & PRESERVED** | Phase 1.14 baseline; `POL-07A` handles mid-month proration detail only |

## 5. Transparent Contradictions Noted Between Historical Notes & Current Code
Per Section 10 quality rules, two nuances between earlier Phase 1.1–1.2 notes and current schema/Phase 1.14 rules are explicitly surfaced (NOT silently resolved):
1. **Collection Reversal Approver (`CLAR-01`):** Phase 1.2 implemented "Manager requests reversal → Accountant approves" for `Collection` reversals, whereas Phase 1.14 Section 4 states "Primary Manager alone approves refunds and cancellations; Accountant prepares/requests corrections." Owner confirmation is requested in `OWNER_DECISION_REGISTER.md` on whether `Collection` reversals should remain Manager-request/Accountant-approve (dual control) OR Accountant-request/Primary-Manager-approve.
2. **Teacher-Owned Cashbox vs Branch Cashbox (`CLAR-02`):** Phase 1.2 referenced `Cashbox.ownerTeacherId` (deferred to schema), whereas `schema.prisma:919-947` currently models `Cashbox` per branch (`branchId`, `assignedCashierId`) and Phase 1.14 Section 4 reaffirms "Independent cashboxes for branches." Owner confirmation is requested in `OWNER_DECISION_REGISTER.md`.
