# Phase 1.18 — Protected URL Leakage Regression Report

**Status:** **PASS**

| Exposure Path | Hidden (FR-04) | Scheduled Before Release (FR-05) | Prerequisite-Locked (FR-07) | Unauthorized Role (`PARENT`/`ACCOUNTANT`/non-PM `ADMIN`) | Evidence |
|---|---|---|---|---|---|
| `GET /api/courses` | Omitted (`0` URLs) | Title/time only (`0` URLs) | Lock metadata only (`0` URLs) | `403 Forbidden` | Vitest `CRIT-01` + Live DB `LIVE-SEC-CRIT01` |
| `GET /api/courses/lessons` | Omitted (`0` URLs) | Title/time only (`0` URLs) | Lock metadata only (`0` URLs) | `403 Forbidden` | Vitest `CRIT-02` + Live DB `LIVE-SEC-CRIT02` |
| `GET /api/courses/:id` | Omitted (`0` URLs; `totalLessons` post-filter) | Title/time only (`0` URLs) | Lock metadata only (`0` URLs) | `403 Forbidden` | Vitest `HIGH-01` + Live DB `LIVE-SEC-HIGH01-02-05` |
| `GET /api/courses/lessons/:id` | `403 LESSON_HIDDEN` | `200 SCHEDULED` (`0` URLs) | `403 PREREQUISITE_EXAM_REQUIRED` (`0` URLs) | `403 Forbidden` | Live Browser `BROWSER-J3` |
| `GET /api/courses/lessons/:id/video-ticket` | `403` (no ticket) | `403` (no ticket) | `403` (no ticket) | `403` | Vitest `CRIT-03` + Live DB `LIVE-SEC-CRIT03` |
| `GET /api/courses/lessons/:id/stream` & `/hls/*` | `403` (no redirect/stream) | `403` (no redirect/stream) | `403` (no redirect/stream) | `403` | Vitest `CRIT-03` |
| Socket.IO `lesson_created` & Push Notifications | Suppressed | Metadata only (no push, no URLs) | Metadata only (no URLs) | Scoped room | Source + Adversarial Review |
| React DOM (`BrdUnifiedLecturePage.tsx`) | Lock screen (`0` URLs) | Scheduled banner (`0` URLs) | Lock screen (`0` URLs) | Route-guarded | Live Browser `BROWSER-J3` + Frontend Vitest |
