# Phase 1.10 — Workstream D: Private Asset Ownership & Storage Remediation (`SEC-05`)

**Classification:** **`PARTIALLY VERIFIED`** *(Static/symlink & lazy init verified; durable `TemporaryAsset` ownership & separate private cloud bucket deferred to Phase 2A / Ops)*  
**Phase 2A Schema Work Required?** **Yes** (`TemporaryAsset.institutionId`, `TemporaryAsset.uploaderId`)

---

## 1. Remediations Implemented
- **Lazy Storage Adapter Initialization (`services/course-service/src/services/storage.adapter.ts:32-118`):**
  - Replaced module-top-level `process.env` capture (which executed before `dotenv.config()` in ESM) with `ensureStorageInitialized()` invoked lazily by `getActiveBackend`, `fetchPrivateCloudAssetBuffer`, `generateSignedUploadUrl`, `uploadBuffer`, `uploadFile`, `deleteFile`, and `getHlsObjectStream`.
  - Adversarial fix: `storageInitialized = true` is set ONLY at the end of `ensureStorageInitialized()` after allowlist/SDK checks succeed (so an initialization error cannot poison subsequent calls into a silent local fallback).
  - Private `assessment-assets` uploads continue to return `/uploads/assessment-assets/<uuid>` (never public R2/Supabase URLs) and retrieve via authenticated `fetchPrivateCloudAssetBuffer`.
- **Fail-Closed `uploadQuestionAsset` Institution Verification (`services/course-service/src/controllers/assessment.controller.ts:1440-1475`):**
  - Added `teacher: { select: { institutionId: true } }` to the assessment lookup and replaced `if (assessment.course && ...)` with fail-closed `const assessmentInstId = resolveAssessmentInstitutionId(assessment); if (!assessmentInstId || assessmentInstId !== callerInstId) return 403`.

## 2. Explicit Phase 2A & Ops Limitations (Do Not Overclaim)
1. **Unlinked Draft Ownership (`TemporaryAsset`):** Without `TemporaryAsset.institutionId` and `TemporaryAsset.uploaderId` (Phase 2A), `linkQuestionAssetsToAssessment` still relies on 128-bit UUID unguessability during the pre-save window (unlinked drafts remain blocked on retrieval `404` and deletion `403`).
2. **Cloud Bucket Separation:** `R2_BUCKET` / `SUPABASE_BUCKET` is still shared with public uploads; production private assets require a dedicated non-public bucket + legacy object migration under separate Ops authorization.
