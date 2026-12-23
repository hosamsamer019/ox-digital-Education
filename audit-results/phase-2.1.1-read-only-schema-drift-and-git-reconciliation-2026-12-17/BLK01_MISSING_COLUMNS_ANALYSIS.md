# Phase 2.1.1 — BLK-01 Missing Columns Analysis

**Date:** 2026-12-17  
**Existing Row Counts in `ox_digital_disposable_verify`:** `Course = 0` rows, `Lesson = 0` rows (`logs/db_readonly_catalog.log`).

---

## Complete Field-by-Field Matrix (7 Missing Columns)

| # | Prisma Model | Field / PG Column | Prisma Type | Expected PG Type | Nullable? | Default | Backfill Required? | Semantic Behavior Impact |
| :-: | :--- | :--- | :--- | :--- | :---: | :--- | :---: | :--- |
| 1 | `Course` | `order` | `Int` | `INTEGER` | `NO` | `0` | No (`DEFAULT 0`) | Safe: `Course` has `0` rows; deterministic tie-break on `createdAt`/`id` preserves ordering for any existing rows |
| 2 | `Lesson` | `order` | `Int` | `INTEGER` | `NO` | `0` | No (`DEFAULT 0`) | Safe: `Lesson` has `0` rows; deterministic ordering fallback preserved |
| 3 | `Lesson` | `homeworkVideoUrl` | `String?` | `TEXT` | `YES` | `NULL` | No | Safe nullable addition for BRD FR-02 homework solution video URL |
| 4 | `Lesson` | `isPublished` | `Boolean` | `BOOLEAN` | `NO` | `true` | No (`DEFAULT true`) | Safe: `DEFAULT true` preserves visibility of any legacy lessons (does not unexpectedly hide lessons) |
| 5 | `Lesson` | `scheduledPublishAt` | `DateTime?` | `TIMESTAMP(3)` | `YES` | `NULL` | No | Safe nullable addition for BRD FR-04 scheduled publishing (`NULL` = no scheduled gate) |
| 6 | `Lesson` | `prerequisiteAssessmentId` | `String?` | `TEXT` | `YES` | `NULL` | No | Safe nullable addition for BRD FR-05 prerequisite quiz gate (`NULL` = no prerequisite) |
| 7 | `Lesson` | `prerequisitePassingScore` | `Decimal? @db.Decimal(5,2)` | `DECIMAL(5,2)` | `YES` | `NULL` | No | Safe nullable addition for BRD FR-05 passing threshold |

## Accompanying Additive Indexes on Existing Tables

- `Course_institutionId_order_idx` ON `"Course"("institutionId", "order")`
- `Lesson_courseId_order_idx` ON `"Lesson"("courseId", "order")`

Both indexes are strictly additive and non-unique, so they cannot fail due to duplicate values.
