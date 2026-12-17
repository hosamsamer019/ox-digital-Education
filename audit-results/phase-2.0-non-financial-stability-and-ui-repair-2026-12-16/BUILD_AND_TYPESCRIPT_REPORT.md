# Phase 2.0 — Build & TypeScript Report

| Package | Command | Exit Code | Archived Log |
|---|---|---:|---|
| `services/course-service` | `npx tsc --noEmit --incremental false` | **`0` (PASS)** | `logs/course_tsc.log` |
| `apps/frontend` | `npx tsc --noEmit --incremental false` | **`0` (PASS)** | `logs/frontend_tsc.log` (post-`NF-06` fix) |
| `apps/frontend` | `npm run build` (`vite build`, 3172 modules) | **`0` (PASS)** | `logs/frontend_build.log` (post-`NF-06` fix) |
