# Phase 2.3 — Regression Test Results

**Date:** 2026-12-17

---

| Check | Package / Scope | Result | Exit Code | Archived Log |
| :--- | :--- | :--- | :---: | :--- |
| TypeScript (`tsc --noEmit`) | `services/course-service` | **PASS** | `0` | `logs/tsc_course_service.log` |
| TypeScript (`tsc --noEmit`) | `apps/frontend` | **PASS** | `0` | `logs/tsc_frontend.log` |
| Production Build (`vite build`) | `apps/frontend` (`3174` modules) | **PASS** | `0` | `logs/frontend_build.log` |
| Backend Vitest | `services/course-service` (`phase2_3_video_streaming.test.ts` 10, `brd_fr01_fr09_acceptance.test.ts` 6, `phase2_0_stability_and_low_fixes.test.ts` 5) | **21 / 21 PASS** | `0` | `logs/vitest_course_service.log` |
| Frontend Vitest | `apps/frontend` (`Phase23InPlatformVideoPlayer.test.tsx` 3, `BrdFr01Fr09Frontend.test.tsx` 6) | **9 / 9 PASS** | `0` | `logs/vitest_frontend.log` |
| Live Service Health & `HEAD` Auth Probe | All 6 local services (`4001–4005`, `5173`) + `HEAD /api/courses/lessons/test-id/stream` → `401` | **PASS** | `0` | `REAL_BROWSER_PLAYBACK_RESULTS.md` |

**Total Automated Tests Executed & Passed in Phase 2.3:** **30 / 30 PASS**, `0` failed.
