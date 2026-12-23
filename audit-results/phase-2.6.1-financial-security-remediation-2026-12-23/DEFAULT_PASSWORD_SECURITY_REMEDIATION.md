# Phase 2.6.1 — Default Password Security Remediation (`H-3`)

- **Classification:** **`CLOSED`** (Independently Verified)

## Implementation Details
1. `services/user-service/src/services/brdSubscription.service.ts` (`createStudentWithTeacherOwnership`):
   - Removed hardcoded `'Student@123456'` and `'Parent@123456'`.
   - When `password` / `parentPassword` is omitted, generates a cryptographically secure random temporary password via `crypto.randomBytes(18).toString('base64url') + '!A1'`, hashes it with `bcrypt.hash(..., 10)`, and sets `mustChangePassword: true` (enforced across all HTTP and Socket.IO `verifyToken` middlewares).
2. `services/user-service/src/services/brdSubscription.service.ts` (`teacherLinkParent`):
   - Removed the remaining hardcoded `'Parent@123456'` caught during the first adversarial review; replaced with CSPRNG password generation + `mustChangePassword: true`.
3. **Credential Hygiene & Preservation:**
   - Generated temporary passwords are never logged or returned in audit logs.
   - Existing real accounts and password hashes are untouched.
