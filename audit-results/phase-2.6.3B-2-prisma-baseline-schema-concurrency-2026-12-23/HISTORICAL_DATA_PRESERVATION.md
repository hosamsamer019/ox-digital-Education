# Historical Data Preservation Evidence

- **Pre-Migration Backup Preserved Untouched:** `audit-results/phase-2.6.3B-2-backups/ox_digital_disposable_verify_20261223_195425.dump` (`259,429 bytes`, SHA-256 `BC476174A34B29C409F13815C9C674D8834D09551E416B69D2A7BE257985952F`).
- **All 15 Pre-Existing Synthetic Seed Rows Preserved Identically (Before & After Stages A–E):**
  - `User`: `7`
  - `Institution`: `1`
  - `Branch`: `1`
  - `Course`: `1`
  - `Lesson`: `1`
  - `CourseEnrollment`: `1`
  - `StudentTeacher`: `1`
  - `StudentMonthlySubscription`: `1`
  - `ProcessedMedia`: `1`
- **Financial Tables Post-Cleanup:** `Collection = 0`, `Payment = 0` (100% of synthetic concurrency test fixtures cleaned by exact `runTag` IDs; zero `TRUNCATE`).
- **Historical Migration Files:** All 10 original `migration.sql` files completely untouched.
