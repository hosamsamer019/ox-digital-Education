# Phase 2.6.1 — Socket.IO & Paid Content Access Remediation (`C-3` / `POLICY 01`)

- **Classification:** **`CLOSED`** (Independently Verified)

## Implementation Details
1. **Handshake Financial Enforcement (`services/course-service/src/socketAuth.ts`):**
   - `socketAuthMiddleware` queries `db.studentTeacher.findMany({ where: { studentId: dbUser.id } })` and invokes `resolveAuthoritativeFinancialAccess(dbUser.role, dbUser.financialAccessStatus, teacherLinks)` **before** joining any `course:${courseId}` room.
   - `LOCKED` and `RESTRICTED` students (including when `StudentTeacher.accessStatus === 'ACTIVE'`) are rejected at handshake with `Authentication error: FINANCIAL_RESTRICTED`.
   - Per-course room joins additionally validate the matching teacher link via `resolveAuthoritativeFinancialAccess`.
2. **Live Long-Lived Socket Recheck & Eviction (`services/course-service/src/socketAuth.ts` & `services/course-service/src/index.ts`):**
   - `recheckSocketFinancialAccess(socket)` re-verifies authoritative DB account state and financial access, calling `socket.disconnect(true)` immediately if a student becomes `LOCKED`, `RESTRICTED`, or deleted.
   - Wired directly into `services/course-service/src/index.ts` on both `socket.use(...)` (every incoming event) and an `unref()`ed 60-second `setInterval` cleared on `disconnect`.
   - Non-student roles (`PRIMARY_MANAGER`, `TEACHER`, `PARENT`) preserve existing scoped room access unchanged.
