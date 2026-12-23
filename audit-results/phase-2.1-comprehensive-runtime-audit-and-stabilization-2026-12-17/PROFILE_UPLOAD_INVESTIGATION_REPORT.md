# Phase 2.1 — Profile Picture Upload Investigation Report

**Date:** 2026-12-17  
**Endpoint:** `POST /api/users/account/profile-picture` (also mounted at `/api/account/profile-picture`)  
**Handler:** `BrdSubscriptionController.uploadProfilePicture` (`services/user-service/src/controllers/brdSubscription.controller.ts:2312`)

---

## 1. Confirmed Root Cause (HTTP 500 `"Error uploading profile picture"`)

1. `services/user-service/src/routes/brdSubscription.routes.ts:231-234` registers `BrdSubscriptionController.uploadProfilePicture` as an unbound method reference.
2. When Express invokes the handler without a receiver in ESM strict mode, `this` is `undefined`.
3. Line `2410` called `this.resolveWritableAvatarDir()`, immediately throwing `TypeError: Cannot read properties of undefined (reading 'resolveWritableAvatarDir')`, which was caught at line `2438` and returned HTTP 500 `{ success: false, message: 'Error uploading profile picture' }`.
4. Helper methods `resolveWritableAvatarDir()` (L2268) and `findAvatarFile()` (L2291) also called `this.getAvatarCandidateDirs()`.
5. Additionally, `getAvatarCandidateDirs()` placed `'/app/storage/avatars'` ahead of workspace-local paths, which on Windows resolves outside the workspace to `D:\app\storage\avatars`.

## 2. Implemented Source-Only Fix (`DEF-05`)

- Replaced all `this.` references in `brdSubscription.controller.ts` with `BrdSubscriptionController.*`.
- Guarded `'/app/storage/avatars'` with `if (process.platform !== 'win32')` so Windows local uploads stay inside workspace `uploads/avatars`.
- Sanitized `safeUserId` and enforced canonical directory containment (`filePath.startsWith(canonicalUploadDir + path.sep)`) before `fs.writeFileSync`.
- Preserved all existing security checks: allowed MIME (`image/jpeg`, `image/png`, `image/webp`), canonical Base64 check, 2 MB binary cap, genuine image header/scanline decoding (`decodeAndValidateImage`), MIME-to-binary match, unpredictable UUID filenames, atomic file unlink rollback on DB failure, and `getAvatar` path-traversal regex guard.

## 3. Verification & Database Safety Limitation

- **Unit Regression Test (`PASS`):** `services/user-service/test/phase2_1_runtime_stabilization.test.ts` invokes `BrdSubscriptionController.uploadProfilePicture` **detached** (`this === undefined`) with a valid 1x1 synthetic PNG into an isolated `os.tmpdir()` directory (cleaned up in `afterEach`) and a mocked `db.user.update` → returns **HTTP 200** with valid `profilePictureUrl` and `{ width: 1, height: 1 }`.
- **Live Persistent DB Limitation (Section 1.2):** Live end-to-end upload against `ox_digital_disposable_verify` was **not executed** because `uploadProfilePicture` performs `db.user.update` (persistent DB write) which is prohibited under Phase 2.1 Section 1.2.
