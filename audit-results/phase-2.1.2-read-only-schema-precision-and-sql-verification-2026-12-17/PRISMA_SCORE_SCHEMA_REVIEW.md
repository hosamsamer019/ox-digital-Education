# Phase 2.1.2 — Prisma Score Schema Review

**Date:** 2026-12-17  
**Inspected File:** `packages/database/prisma/schema.prisma` (read-only, SHA-256 unchanged: `2F1606704AB09E2DB0E72F1833DCF05E875E39454BE941C7771A8F3972A0DAFA`)

---

## Verified Score Fields in `schema.prisma`

1. `OfflineCenterExam.maxScore` (line 1941): `Decimal @db.Decimal(6, 2)` — non-null, range up to `9999.99`.
2. `OfflineCenterExamGrade.obtainedScore` (line 1956): `Decimal @db.Decimal(6, 2)` — non-null, range up to `9999.99`.
3. `Lesson.prerequisitePassingScore` (line 323): `Decimal? @db.Decimal(5, 2)` — nullable, range up to `999.99`.

## Verdict

**`PRISMA SCORE CONSISTENCY: PASS`** — Every FR-09 and FR-05 score field in `schema.prisma` matches the owner-accepted Phase 1.15–1.19 specification and the backend/frontend validation boundaries.
