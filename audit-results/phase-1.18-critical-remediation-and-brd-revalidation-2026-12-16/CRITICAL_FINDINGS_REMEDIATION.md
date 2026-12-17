# Phase 1.18 — Critical Findings Remediation (CRIT-01..CRIT-03)

All 3 CRITICAL findings from Phase 1.17 are **CLOSED** and verified by both unit tests (`phase1_18_security_and_brd_closure.test.ts`) and live real-PostgreSQL API tests (`LIVE-SEC-CRIT01..03`):

| ID | File / Endpoint | Root Cause Closed | Verification Evidence |
|---|---|---|---|
| **CRIT-01** | `services/course-service/src/controllers/course.controller.ts` (`GET /api/courses`) | Added `deletedAt: null`, deterministic `orderBy`, `evaluateLessonAccessForStudent` URL stripping on embedded lessons for students, and explicit `403` fail-closed denial for `PARENT`, `ACCOUNTANT`, and non-PM `ADMIN`. | Vitest `CRIT-01` PASS + Live DB `LIVE-SEC-CRIT01` PASS (0 leaked URLs; `PARENT`/`ACCOUNTANT`/non-PM `ADMIN` = `403`). |
| **CRIT-02** | `services/course-service/src/controllers/course.controller.ts` (`GET /api/courses/lessons`) | Added `deletedAt: null`, `isPublished: true` for students, `evaluateLessonAccessForStudent` URL stripping, and explicit `403` denial for `PARENT`, `ACCOUNTANT`, and non-PM `ADMIN`. | Vitest `CRIT-02` PASS + Live DB `LIVE-SEC-CRIT02` PASS (0 leaked URLs; `ACCOUNTANT` = `403`). |
| **CRIT-03** | `services/course-service/src/controllers/course.controller.ts` (`video-ticket`, `stream`, `hls`) | Enforced `deletedAt: null`, institution check, and live `evaluateLessonAccessForStudent` gating on `generateLessonVideoTicket`, `streamLessonVideo`, and `streamLessonHls` (plus `activeMediaId` preserved for Drive HLS and `isSafeContentUrl` check before `res.redirect`). | Vitest `CRIT-03` PASS + Live DB `LIVE-SEC-CRIT03` PASS (`HIDDEN`/`SCHEDULED`/`GATED` all `403`). |
