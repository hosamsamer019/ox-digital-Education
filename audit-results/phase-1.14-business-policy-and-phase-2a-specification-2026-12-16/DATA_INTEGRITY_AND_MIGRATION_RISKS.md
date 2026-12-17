# Data Integrity & Migration Risks — Pre-Phase 2A Assessment (Phase 1.14)

**Status:** Read-Only Risk Analysis. **No live customer/production database was inspected or queried** (per strict safety boundary — live data-quality counts are marked `NOT VERIFIED` until authorized pre-migration checks run).

---

## 1. Historical Data & Migration Risk Matrix

| Risk Area | Risk Level | Concrete Failure Mode | Required Pre-Migration Check (Read-Only SQL) | Mitigation & Rollback |
|---|---|---|---|---|
| **1. Duplicate `(provider, providerOrderId)` rows** | **HIGH** | `CREATE UNIQUE INDEX` fails and aborts migration if duplicate rows exist from pre-Phase 1.12 races or mixed casing (`'STRIPE'` vs `'stripe'`). | `SELECT LOWER(TRIM(provider)), "providerOrderId", COUNT(*) FROM "Payment" WHERE "providerOrderId" IS NOT NULL GROUP BY 1, 2 HAVING COUNT(*) > 1;` | NEVER silently delete duplicates. Present exact rows to owner for explicit archival decision before adding constraint. Rollback: drop unique constraint. |
| **2. `Float` → `Decimal(12, 2)` Precision Drift** | **HIGH** | Historical `Float` values with binary rounding artifacts (e.g., `199.99000000000001`), negative values, `NaN`, or >2 decimals could alter historical sums or fail conversion. | `SELECT id, amount FROM "Payment" WHERE amount IS NULL OR amount < 0 OR ABS(amount - ROUND(amount::numeric, 2)) > 0.0001;` (repeat for `"Course".price`). | Require owner approval of rounding rule (`ROUND(x::numeric, 2)`); verify pre- vs post-migration `SUM(amount)` equals exact expected delta (0.00). Rollback: restore from `pg_dump`. |
| **3. Orphaned `Payment.courseId` on FK Creation** | **HIGH** | Adding `FOREIGN KEY ("courseId") REFERENCES "Course"(id) ON DELETE RESTRICT` fails if any historical `Payment.courseId` points to a deleted or nonexistent course. | `SELECT id, "courseId" FROM "Payment" WHERE "courseId" IS NOT NULL AND "courseId" NOT IN (SELECT id FROM "Course");` | Preserve raw ID in `metadata.orphanedCourseId` and set `courseId = NULL` ONLY with owner sign-off, or restore missing course stub. Rollback: drop FK constraint. |
| **4. Cross-Institution `Payment.courseId` Mismatch** | **MEDIUM** | Historical `Payment.institutionId` differs from `Course.institutionId` (or either is `NULL`). | `SELECT p.id, p."institutionId", c."institutionId" FROM "Payment" p JOIN "Course" c ON c.id = p."courseId" WHERE p."institutionId" IS DISTINCT FROM c."institutionId";` | Flag for owner/admin review before enforcing tenant invariants. |
| **5. `Prisma.Decimal` Runtime Breaking Changes** | **MEDIUM** | Switching `Payment.amount` and `Course.price` from `number` to `Prisma.Decimal` can break arithmetic (`+`, `===`) in controllers/analytics if not updated across all 5 services. | Static grep + full 5-service `tsc --noEmit` + real-Postgres integration suite on disposable DB. | Regenerate Prisma Client, remove `(db as any)` casts in `payment.controller.ts`, and test every monetary calculation against real PostgreSQL before release. |
| **6. Rollback & Lock Contention Risk** | **MEDIUM** | `ALTER TABLE "Payment" ALTER COLUMN amount TYPE NUMERIC(12,2)` acquires an `ACCESS EXCLUSIVE` lock on `"Payment"`. | Measure row count and migration duration on a cloned/disposable backup first. | Run during scheduled maintenance window after verified `pg_dump --format=custom` backup and tested restore procedure. |

## 2. Explicitly Unverified Items (Read-Only Boundary)
- Live row counts, duplicate counts, orphaned `courseId` counts, and `Float` rounding anomalies in any production or staging database are **`NOT VERIFIED`** in Phase 1.14 because database connections are strictly prohibited in this phase.
