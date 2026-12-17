# Phase 1.6 — Private Assessment Asset Authorization Report (SEC-05)

## 1. Upload Pipeline
1. **Entry & Filter:** `services/course-service/src/middlewares/upload.middleware.ts:106-132` (`imageUploadMiddleware` enforces `IMAGE_MIME_TYPES` allowlist: `image/jpeg`, `image/png`, `image/webp`; blocks HTML/SVG/active content).
2. **Authorization & Validation:** `services/course-service/src/controllers/assessment.controller.ts:1155-1205` verifies `callerInstId`, `assessment.course.institutionId === callerInstId`, `isPrimaryManager` or owning teacher, then runs `validateImageSignature` AND `validateMagicBytes(fileBuffer, effectiveMime)`.
3. **Storage Naming:** `services/course-service/src/services/storage.adapter.ts:220-226, 290-303` re-validates magic bytes and calls `generateSafeStorageFilename(mimetype)` (`<UUID>.<allowlisted-ext>`), **never trusting `originalName`**.

## 2. Retrieval Pipeline & Direct Static Prevention
1. **Authorized Controller Route:** `services/course-service/src/index.ts:44` mounts `app.get('/uploads/assessment-assets/:filename', verifyToken, serveAuthorizedAssessmentAsset)` BEFORE `express.static`.
2. **Direct Static Access Blocked:** `services/course-service/src/index.ts:55-58` explicitly returns `403 Direct static access to private assessment assets is forbidden` for any request matching `assessment-assets` or `assessment-assets/*` that falls through to `/uploads` static middleware.
3. **Institution & Role Enforcement (`services/course-service/src/controllers/privateAsset.controller.ts:16-94`):**
   - Strict filename regex `^[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$` (`400` on traversal/HTML/SVG/double extensions).
   - Derives `callerInstitutionId` strictly from authenticated `req.user.institutionId` (`403` if missing).
   - Resolves `db.temporaryAsset.findFirst({ where: { storageKey: 'assessment-assets/' + filename, deletedAt: null }, include: { assessment: { include: { course } } } })`.
   - Returns **uniform `404 Asset not found`** when asset is missing, unlinked (`assessmentId: null`), belongs to another institution, or caller lacks role/course authorization (PM of institution, owning teacher, or enrolled student/parent).
   - Sets `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cache-Control: private, no-store`, `Cross-Origin-Resource-Policy: same-site`.
4. **Schema Note (Phase 2):** Because `TemporaryAsset` (`schema.prisma:841-858`) has no `institutionId` or `uploaderId` column, unlinked draft assets (`assessmentId: null`) fail closed (`404`) rather than guessing ownership from the file path.
