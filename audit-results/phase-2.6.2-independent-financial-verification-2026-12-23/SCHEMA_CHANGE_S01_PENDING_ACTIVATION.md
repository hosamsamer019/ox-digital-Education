# Phase 2.6.2 — Schema Change Assessment: S-01 (`FinancialAccessStatus.PENDING_ACTIVATION`)

- **Recommendation:** **`CAN BE AVOIDED`** (Do NOT add this enum value unless a future product phase explicitly requires a 5-state financial access machine.)
- **Current Schema (`packages/database/prisma/schema.prisma:1621-1626, 194, 1717`):**
  `enum FinancialAccessStatus { ACTIVE, GRACE_PERIOD, LOCKED, RESTRICTED }`.

## Independent Assessment
1. **Does `LOCKED` already provide required fail-closed security?** **YES.** Both `POST /api/users` (`user.controller.ts:567`) and `POST /api/teacher/students` (`brdSubscription.service.ts:77-78`) initialize new `CENTER_STUDENT` accounts as `LOCKED`, and `resolveAuthoritativeFinancialAccess()` (`packages/shared/src/financialAccess.ts:72-77`) blocks `LOCKED` immediately across all services.
2. **Is initial activation already distinguishable from overdue non-payment?** **YES at the `User` level.** `MonthlyFeeAccessControlService` (`monthlyFeeAccessControl.service.ts:306-309`) sets `User.financialAccessStatus = 'RESTRICTED'` for overdue monthly fees (never `LOCKED`), and `monthlyFeeAccessControl.service.ts:360-363` permits `LOCKED -> ACTIVE` **only** on explicit `'MANAGER_COLLECTION_APPROVAL'`.
3. **Blast Radius & Naming Collision:**
   - Adding a 5th enum value requires updating strict allowlists/unions across `packages/shared/src/financialAccess.ts`, `auth.controller.ts`, `brdSubscription.controller.ts`, `brdSubscription.service.ts`, `monthlyFeeAccessControl.service.ts`, `accessControl.controller.ts`, and 5+ frontend components.
   - `PENDING_ACTIVATION` is already used as a computed **staff** status for `mustChangePassword` (`user.controller.ts:1288`, `TeamManagementPage.tsx:179, 264, 449`), creating semantic collision.
4. **Better Non-Schema Fix:** Update `ProtectedRoute.tsx:23`, `AuthContext.tsx:43`, `FinancialRestrictedPage.tsx:31`, `ContextualGuidanceBanner.tsx:75`, and `accessControl.controller.ts:444, 502` (which currently check `=== 'RESTRICTED'` only) to also handle `'LOCKED'`.
