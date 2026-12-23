# Phase 2.1 — Observed Errors Root-Cause Report

**Date:** 2026-12-17  
**Evidence Logs:** `logs/schema_vs_db_diff.log`, `logs/phase0_env_discovery.log`

---

## Summary Table of All 6 Owner-Reported HTTP 500 Failures

| Failure | Endpoint / UI | Exact Root Cause | Source-Only Fixable? | Resolution Status |
| :--- | :--- | :--- | :---: | :--- |
| **A** | `GET /api/analytics/admin` (`AdminHomePage.tsx`, `ReportsPage.tsx`) | `services/analytics-service/src/controllers/analytics.controller.ts:174` ran `db.course.findMany({ where: { institutionId }, include: { exams: { include: { attempts: true } } }, take: 5 })` without explicit `select`, causing Prisma to select missing `Course.order` (`P2022`) and over-fetch `Exam.questions` / `ExamAttempt.answers`. | **YES** | **FIXED (`DEF-01`)** — switched to explicit `select: { id, title, exams: { select: { attempts: { select: { score } } } } }` |
| **B** | `GET /api/courses/?page=1&limit=10&includeArchived=true` (`CoursesManagementPage.tsx`) | **Database Schema Drift (`P2022`)**: `ox_digital_disposable_verify` (`127.0.0.1:5435`) is missing `Course.order` and 6 `Lesson` columns (`order`, `homeworkVideoUrl`, `isPublished`, `scheduledPublishAt`, `prerequisiteAssessmentId`, `prerequisitePassingScore`) added in Phase 1.15/1.18 for BRD FR-01..FR-09. | **NO** (requires DB sync; stripping BRD fields would regress FR-01..FR-09) | **`OWNER APPROVAL REQUIRED` (`BLK-01`)** |
| **C** | `GET /api/courses/video-library` | **Database Schema Drift (`P2022`)**: `brdEducation.controller.ts` (`getCategorizedVideoLibrary`) queries `Course.order` and missing `Lesson.*` BRD columns on `ox_digital_disposable_verify`. | **NO** | **`OWNER APPROVAL REQUIRED` (`BLK-01`)** |
| **D** | `GET /api/courses/offline-exams` | **Database Schema Drift (`P2021`)**: Tables `OfflineCenterExam`, `OfflineCenterExamGrade`, and `CenterHomeworkRecord` defined in `schema.prisma` do **not exist** in `ox_digital_disposable_verify` (`64` tables in DB vs. `67` models in Prisma schema). | **NO** | **`OWNER APPROVAL REQUIRED` (`BLK-02`)** |
| **E** | `GET /api/courses/` (`ExamsManagementPage.tsx`) | Same exact **Database Schema Drift (`P2022`)** as Failure B (`Course.order` + 6 `Lesson.*` columns missing in `ox_digital_disposable_verify`). | **NO** | **`OWNER APPROVAL REQUIRED` (`BLK-01`)** |
| **F** | `POST /api/users/account/profile-picture` (`Error uploading profile picture`) | **Unbound `this` in Express handler**: `services/user-service/src/controllers/brdSubscription.controller.ts:2410` called `this.resolveWritableAvatarDir()` inside `uploadProfilePicture` (mounted detached at `brdSubscription.routes.ts:233`). In ESM strict mode `this === undefined`, throwing `TypeError: Cannot read properties of undefined (reading 'resolveWritableAvatarDir')` → HTTP 500 on every upload. Additionally, lines `2268`/`2291` used `this.getAvatarCandidateDirs()` and line `2252` prioritized `/app/storage/avatars` before workspace-local paths on Windows. | **YES** | **FIXED (`DEF-05`)** — replaced `this.` with `BrdSubscriptionController.*`, guarded `/app/storage/avatars` to non-Windows, added `safeUserId` & canonical path containment check |

---

## Exact Schema Drift Inventory (`ox_digital_disposable_verify` vs `schema.prisma`)

- **Missing Tables (`3`):** `CenterHomeworkRecord`, `OfflineCenterExam`, `OfflineCenterExamGrade`
- **Missing Columns (`7`):** `Course.order`, `Lesson.homeworkVideoUrl`, `Lesson.isPublished`, `Lesson.order`, `Lesson.prerequisiteAssessmentId`, `Lesson.prerequisitePassingScore`, `Lesson.scheduledPublishAt`
- **Smallest Required Owner-Approved Action:** Run `npx prisma db push --schema=packages/database/prisma/schema.prisma` (additive, non-destructive — no `--force-reset`, no `--accept-data-loss`) against `ox_digital_disposable_verify` (`127.0.0.1:5435`) ONLY. Not executed in Phase 2.1 per Section 1.2 database protection rules.
