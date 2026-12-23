# Safe Reconciliation Recommendation

**Current Status:** **`BLOCKED`** *(no reconciliation executed; awaiting explicit owner approval)*

## Recommended Path: **Option 1 (In-Place RLS Reconciliation + Verified Baseline)**
- **Why Option 1 is recommended for `ox_digital_disposable_verify`:**
  1. **Zero Data Loss:** Preserves all 15 existing synthetic seed rows (`7` Users, `1` Institution, `1` Branch, `1` Course, `1` Lesson, `1` CourseEnrollment, `1` StudentTeacher, `1` StudentMonthlySubscription, `1` ProcessedMedia) without requiring re-seeding.
  2. **Zero Application Breakage:** Proven safe because `ox_verify` is PostgreSQL `SUPERUSER` + `BYPASSRLS` + owner of all 28 tables (`relforcerowsecurity = false`).
  3. **Production-Relevant Rehearsal:** Directly validates the exact in-place baseline procedure (`apply missing RLS -> verify 28 tables -> prisma migrate resolve --applied × 10 -> apply S-02 & S-03 -> run 11 real PostgreSQL concurrency tests`) while keeping the verified Stage B backup (`BC476174...`) untouched.

## Alternative Path: **Option 2 (Clean Disposable Rebuild via `prisma migrate deploy`)**
- Also **technically safe** if the owner prefers validating full 10-migration replay from an empty database and does not need the 15 existing synthetic seed rows (which remain backed up in `ox_digital_disposable_verify_20261223_195425.dump`).

## Mandatory Production/Staging Guardrail (Applies Regardless of Option)
Before ever running `20261001_enable_rls` on a production or staging database, the owner MUST verify that the runtime application DB role either owns the tables, holds `BYPASSRLS`, or is `service_role`/`postgres` — otherwise enabling RLS with 0 `pg_policies` will cause immediate default-deny across all 28 tables.
