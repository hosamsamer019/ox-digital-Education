# Phase 2.2 — Source Change Manifest

**Date:** 2026-12-17

---

## Modified Source Files (Phase 2.2 Only)
1. `services/user-service/src/routes/brdSubscription.routes.ts` — moved `/avatars/:filename` and `/storage/avatars/:filename` behind `verifyToken, tenantContextMiddleware()`.
2. `services/user-service/src/controllers/brdSubscription.controller.ts` — hardened `getAvatar` with authentication, owner/same-institution staff/linked-parent authorization, strict filename regex + path traversal rejection, and `Cache-Control: private`.
3. `apps/frontend/src/app/components/shared/AccountSettingsPage.tsx` — replaced raw `<img src>` with `AuthenticatedAvatar`.
4. `apps/frontend/src/app/components/shared/SharedLayout.tsx` — replaced both sidebar and topbar `<img src>` with `AuthenticatedAvatar`.
5. `apps/frontend/src/app/components/teacher/TeacherStudentsPage.tsx` — replaced student list `<img src>` with `AuthenticatedAvatar`.

## Newly Created Files (Phase 2.2 Only)
1. `apps/frontend/src/app/components/shared/AuthenticatedAvatar.tsx` — authenticated blob image loader with `URL.revokeObjectURL` cleanup, failed-URL per-token cache, and fallback rendering.
2. `services/user-service/test/phase2_2_avatar_security.test.ts` — 8 backend avatar authorization & path-traversal tests.
3. `apps/frontend/src/app/test/Phase22AvatarAuth.test.tsx` — frontend `AuthenticatedAvatar` blob fetch, object URL revocation, and retry-loop prevention tests.

## Preserved Prior Workspace Changes
All 6 Phase 2.1 modified files, 2 Phase 2.1 test files, and Phase 2.1 / 2.1.1 / 2.1.2 audit directories were preserved untouched. Zero Git mutations executed.
