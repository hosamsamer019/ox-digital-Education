# Phase 2.2 — Avatar 401 Root Cause and Secure Remediation

**Date:** 2026-12-17  
**Verdict:** **`AVATAR AUTHENTICATION: PASS`**

---

## 1. Root Cause
1. In `services/user-service/src/index.ts`, `userRoutes` (which enforces `verifyToken, tenantContextMiddleware()` on `/api/users/*`) is mounted before `brdSubscriptionRoutes`.
2. Meanwhile, frontend components (`AccountSettingsPage.tsx`, `SharedLayout.tsx`, `TeacherStudentsPage.tsx`) rendered `/api/users/avatars/:filename` directly inside `<img src={...}>`. Because browser `<img>` tags do not send Axios `Authorization: Bearer` headers, every render produced **`401 Unauthorized`**.

## 2. Secure Remediation (Zero Public Bypass)

### Backend (`brdSubscription.routes.ts` & `brdSubscription.controller.ts:getAvatar`)
- Moved `GET /avatars/:filename` and `GET /storage/avatars/:filename` **after** `router.use(verifyToken, tenantContextMiddleware())` so avatar endpoints are **always authenticated** regardless of mount path.
- Added strict owner/institution/parent authorization in `getAvatar`:
  - `401` if unauthenticated.
  - `400` for invalid filename or path traversal (`..`, `/`, `\`, regex mismatch).
  - Allows avatar owner (`callerId === ownerId`), same-institution staff (`ADMIN`, `PRIMARY_MANAGER`, `TEACHER`, `ACCOUNTANT`), or same-institution linked `PARENT` (`owner.parentId === callerId`).
  - Denies cross-institution users and unrelated students with **`403 Forbidden`**.
  - Returns **`404`** if file is absent on disk.
  - Uses **`Cache-Control: private, max-age=3600`** + `X-Content-Type-Options: nosniff`.

### Frontend (`AuthenticatedAvatar.tsx` + 3 Consumers)
- Created `apps/frontend/src/app/components/shared/AuthenticatedAvatar.tsx` which fetches protected `/api/users/avatars/*` via authenticated `userApi.get(..., { responseType: 'blob' })`, creates a managed object URL, revokes it via `URL.revokeObjectURL` on cleanup/unmount, caches failed URLs per token to eliminate repeated failed requests/retry loops, and renders a stable fallback avatar on failure.
- Wired into `AccountSettingsPage.tsx`, `SharedLayout.tsx` (sidebar + top bar), and `TeacherStudentsPage.tsx`.

## 3. Verification Evidence
- **Backend Vitest (`phase2_2_avatar_security.test.ts`):** **8 / 8 PASS** (401 unauth, 400 traversal/invalid, 200 owner, 200 same-inst teacher, 200 linked parent, 403 cross-inst, 403 other student, 404 missing).
- **Live Authenticated Proxy E2E (`logs/live_authenticated_api_e2e.log`):**
  - Unauthenticated teacher avatar → **`401`**
  - Unrelated student requesting teacher avatar → **`403`**
  - Invalid filename → **`400`**
  - Authenticated teacher requesting own avatar → **`200 OK`** (streams real avatar file with `Cache-Control: private`)
- **Frontend Vitest (`Phase22AvatarAuth.test.tsx`):** Verified authenticated blob fetch, `URL.revokeObjectURL` cleanup, fallback rendering, and zero retry loops.
