# Phase 2.6 — Account Activation Authorization Audit

Audit of every code path capable of activating, unlocking, restricting, locking, or deleting a student account.

---

## 1. Complete Inventory of Activation & Status-Mutation Paths

| Path | Role Check | Approval / SoD Gate | Gap / Finding |
|---|---|---|---|
| `POST /api/users` (`user.controller.ts:370-581`) | `PRIMARY_MANAGER`, `TEACHER`, `ACCOUNTANT` | None — student created `ACTIVE` immediately | No `PENDING_ACTIVATION` state (`C-2`, `L-2`). |
| `POST /api/teacher/students` (`brdSubscription.service.ts:28-203`) | `TEACHER` / `PRIMARY_MANAGER` | None — sets `User.financialAccessStatus = ACTIVE` and `StudentTeacher.accessStatus = ACTIVE` despite `UNPAID` initial month | Immediate access without payment (`C-2`); hardcoded password `'Student@123456'` without `mustChangePassword: true` (`H-3`). |
| `POST /api/accountant/payments` (`brdSubscription.service.ts:723-974`) | `ACCOUNTANT` only | None — immediately sets `StudentTeacher.accessStatus = 'ACTIVE'` | Unilateral accountant activation without reconciliation or PM approval; unlocks even with remaining overdue months (`C-2`). |
| `POST /api/accounting/collections` (`collections.controller.ts:25-470`) | `ACCOUNTANT`, `PRIMARY_MANAGER` | None — immediately triggers `MonthlyFeeAccessControlService` to set `User.financialAccessStatus = 'ACTIVE'` | Unilateral accountant reactivation prior to cashbox reconciliation or PM approval (`C-2`). |
| `POST /api/manager/students/:studentId/exception-activation` (`brdSubscription.service.ts:1060-1108`) | `PRIMARY_MANAGER` only | Canonical PM check (`isAuthorizedPrimaryManager`) | Proper PM authority, but non-atomic status+audit write (`H-2`) and server-local timezone date math (`M-5`). |
| `PUT /api/manager/financial-access-policy` (`accessControl.controller.ts:80-216`) | `PRIMARY_MANAGER` only | Canonical PM check | Proper PM authority; note that disabling/omitting `MonthlyFeePolicy` causes `MonthlyFeeAccessControlService:207` to fail open and reactivate `RESTRICTED` students. |
| `DELETE /api/users/:id` & `POST /api/users/bulk-delete` (`user.controller.ts:938-1049`) | `PRIMARY_MANAGER` only | Canonical PM check | Hard-delete only (no suspend/reactivate); does not call `revokeAllUserSessions()` (`M-2`). |

---

## 2. Missing Authorization Controls

1. **No `PENDING_ACTIVATION` -> `VERIFIED` -> `ACTIVE` State Machine:** Students default to `ACTIVE` in Prisma (`schema.prisma:194, 1717`).
2. **No Primary Manager Activation Approval Queue:** There is no pending-approval workflow separating payment recording (`ACCOUNTANT`) from final activation approval (`PRIMARY_MANAGER`).
3. **No Administrative Suspend / Reactivate Endpoint:** Accounts cannot be administratively suspended with immediate session/ticket revocation without hard-deleting the user record.
4. **Canonical Primary Manager Check Consistency:** Where implemented (`isAuthorizedPrimaryManager`), the canonical `role === 'ADMIN' && isPrimaryManager === true` check is properly enforced; the defect is that activation happens **outside** PM-gated endpoints.
