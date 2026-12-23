# Phase 2.4.1 — Git & Environment Baseline

- **Audit Date:** 2026-12-17
- **Workspace Root:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`
- **Git Repository Root:** `D:/OX-DIGITAL/Mathe/OX-DIGITAL-GITHUB`
- **Git Branch:** `main` (`main...origin/main`)
- **Git HEAD:** `2d4fdb38996976ef2b6fba963a10665d5320c246`
- **Pre-Audit Working Tree:** `34` status lines (`13` modified tracked files, `20` untracked files/directories, `1` branch header) — recorded in `GIT_STATUS_BEFORE_AND_AFTER.txt` and `logs/git_status_before.txt`.

## Local Service Status (Pre-Audit Verification)

| Service | Loopback URL | HTTP Status |
|---|---|---|
| `auth-service` | `http://127.0.0.1:4001/health` | `200 OK` |
| `user-service` | `http://127.0.0.1:4002/health` | `200 OK` |
| `ai-service` | `http://127.0.0.1:4003/health` | `200 OK` |
| `course-service` | `http://127.0.0.1:4004/health` | `200 OK` |
| `analytics-service` | `http://127.0.0.1:4005/health` | `200 OK` |
| `frontend` (Vite) | `http://127.0.0.1:5173/` | `200 OK` |

## Read-Only Database Identity Verification

Executed strictly read-only (`SET default_transaction_read_only = on`) against container `ox-digital-verify-postgres` (`127.0.0.1:5435`):

| Field | Verified Value |
|---|---|
| `current_database()` | `ox_digital_disposable_verify` |
| `total_lessons` | `1` |
| `with_video_url` | `1` |
| `drive_urls` | `1` |
| `youtube_urls` | `0` |
| `hw_video_urls` | `0` |

## Google Drive Environment Key Audit (Names Only — Zero Values Read/Printed)

| File | Matching `GOOGLE`/`DRIVE` Keys |
|---|---|
| `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB\.env` | `0` |
| `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB\services\course-service\.env` | `0` |

## Discrepancies Found vs. Phase 2.4 Self-Reported Conclusions
1. Phase 2.4 marked `VIDEO_SECURITY_AUDIT.md` clean with zero open findings; this independent audit identified **3 HIGH**, **6 MEDIUM**, **3 LOW**, and **1 INFORMATIONAL** real issues (detailed in `FINDINGS_AND_REMEDIATION_PLAN.md`).
2. Phase 2.4 reported real browser YouTube playback could not be demonstrated due to `0` YouTube lessons in DB and missing Chrome `DevToolsActivePort`; this audit successfully demonstrated real YouTube playback in Edge Chromium using an in-memory API intercept against the running production frontend (`0` DB writes).
3. Phase 2.4 did not note that running all Vitest suites together under `--pool=vmThreads --maxWorkers=1` exhibits cross-file `vi.mock` state bleed (all 33/33 tests pass when each file runs in isolation).
