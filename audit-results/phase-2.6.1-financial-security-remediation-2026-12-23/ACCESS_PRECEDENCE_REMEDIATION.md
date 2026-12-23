# Phase 2.6.1 — Access Precedence Remediation (`POLICY 01` / `C-1`)

- **Classification:** **`CLOSED`** (Independently Verified)

## Implementation Details
1. **Single Authoritative Resolver (`packages/shared/src/financialAccess.ts`, exported via `packages/shared/src/index.ts`):**
   - `resolveAuthoritativeFinancialAccess(role, userFinancialStatus, teacherLinks, now)` enforces strict precedence: `LOCKED > RESTRICTED > GRACE_PERIOD > ACTIVE`.
   - Non-student roles return `{ allowed: true, effectiveStatus: 'ACTIVE' }`.
   - Missing, empty, or invalid student status fails closed (`{ allowed: false, effectiveStatus: 'LOCKED' }`).
   - Account-level `User.financialAccessStatus = 'LOCKED' | 'RESTRICTED'` immediately returns `allowed: false` and can **never** be overridden by `StudentTeacher.accessStatus = 'ACTIVE'`.
   - Suspended/inactive `StudentTeacher` links (`status !== 'ACTIVE'`) fail closed.
   - Explicit non-expired manager exception (`exceptionActiveUntil > now`) is honored for link-level lock/restriction when account-level status is not blocked.
2. **Cross-Service Wiring (Zero Conflicting Resolvers):**
   - `services/course-service/src/utils/enrollment.ts`: `isTeacherScopedStudentAccessAllowed` delegates directly to `resolveAuthoritativeFinancialAccess`.
   - `services/course-service/src/middlewares/auth.middleware.ts`: `verifyToken` loads all `studentTeacher` links for `CENTER_STUDENT`, `ONLINE_STUDENT`, and `STUDENT` and delegates to `resolveAuthoritativeFinancialAccess`.
   - `services/course-service/src/socketAuth.ts`: `socketAuthMiddleware` and `recheckSocketFinancialAccess` delegate to `resolveAuthoritativeFinancialAccess`.
   - `services/ai-service/src/middlewares/auth.middleware.ts`: `evaluateAiFinancialAccess` and `verifyToken` (covering `CENTER_STUDENT`, `ONLINE_STUDENT`, and `STUDENT`) delegate to `resolveAuthoritativeFinancialAccess`.
   - `services/user-service/src/controllers/brdSubscription.controller.ts`: `resolveAuthoritativeAccessStatus` delegates to `resolveAuthoritativeFinancialAccess`.
