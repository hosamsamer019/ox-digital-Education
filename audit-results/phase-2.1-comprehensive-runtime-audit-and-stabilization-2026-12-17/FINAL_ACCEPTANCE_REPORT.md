# Phase 2.1 — Final Acceptance Report

**Date:** 2026-12-17  
**Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Branch / HEAD:** `main` / `2d4fdb38996976ef2b6fba963a10665d5320c246`

---

## 1. Required Separate Status Categories (Section 11)

- **IMPLEMENTATION STATUS:** **`PHASE 2.1: ACCEPTED WITH LIMITATIONS`**
- **FUNCTIONAL RUNTIME STATUS:** **`PARTIALLY FUNCTIONAL`** *(Admin/Teacher/Risk analytics + profile upload + video upload/external exam URLs stabilized; `GET /api/courses/*`, `/video-library`, and `/offline-exams` require owner-approved additive DB schema sync)*
- **DATABASE/DATA SAFETY:** **`NO DATABASE OR PERSISTENT DATA CHANGES`** *(with **`OWNER APPROVAL REQUIRED`** documented for `BLK-01` & `BLK-02`)*
- **LOCAL PROJECT STATUS:** **`RUNNING AND VERIFIED`** *(all 6 local services + isolated Postgres/Redis running on `127.0.0.1` only)*
- **GIT STATE:** Branch `main` (`origin/main`), HEAD `2d4fdb38996976ef2b6fba963a10665d5320c246`, `6` unstaged modified source files + `2` new test files + Phase 2.1 `audit-results/` folder (`0` Git mutations performed).

---

## 2. Summary of Fixes vs. Owner-Approval Blockers

### Fixed & Independently Verified (`APPROVED / PASS`, 0 Open Adversarial Findings)
- **`DEF-01`** (`Failure A` — `GET /api/analytics/admin`): Explicit `select` on `db.course.findMany`.
- **`DEF-02`** (`GET /api/analytics/teacher/:id`): Explicit `select` on `db.course.findMany`.
- **`DEF-03`** (`GET /api/analytics/risk`): Explicit `select` on `enrollments.course`.
- **`DEF-04`** (`GET /api/users/risks`): Explicit `select` on `course`, `lessons`, `exams`, and `student` (eliminates `User.password` over-fetching).
- **`DEF-05`** (`Failure F` — `POST /api/users/account/profile-picture`): Fixed unbound `this.resolveWritableAvatarDir()` / `this.getAvatarCandidateDirs()`, guarded `/app/storage/avatars` on Windows, added `safeUserId` & canonical path containment.
- **`DEF-06`** (Video upload URLs): Added `uploadApi` (`/api/upload`) with auth interceptor in `api.ts` and updated `course.service.ts`.
- **`DEF-07`** (External exam login): Fixed `AuthContext.loginGuest` URL (`/external-exam`), session persistence (`token`, `edu-user`, `setUser`), fail-closed `success` flag, and structured error forwarding (`code`, `openAt`, `closeAt`).

### Remaining Blockers Requiring Separate Owner Approval
- **`BLK-01` (`Failures B, C, E`)** & **`BLK-02` (`Failure D`)**: Local database `ox_digital_disposable_verify` (`127.0.0.1:5435`) is missing 7 BRD columns (`Course.order` + 6 `Lesson.*` columns) and 3 BRD tables (`OfflineCenterExam`, `OfflineCenterExamGrade`, `CenterHomeworkRecord`).
- **Smallest Safe Action Requested:** Owner approval to run `npx prisma db push --schema=packages/database/prisma/schema.prisma` (non-destructive additive sync — zero `--force-reset`, zero `--accept-data-loss`) exclusively against `ox_digital_disposable_verify` (`127.0.0.1:5435`).
