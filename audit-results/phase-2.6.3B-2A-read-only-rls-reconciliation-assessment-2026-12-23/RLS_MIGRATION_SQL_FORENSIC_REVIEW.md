# Forensic SQL Review of Both Blocked Historical Migrations

## 1. `packages/database/prisma/migrations/20261001_enable_rls/migration.sql`
- **SHA-256:** `1A52957640849E739BE31321D09C971E713C90A38F5EED18C163E437341EBBC6` (52 lines, 2,848 bytes)

| Lines | Statement(s) | Exact Effect Classification | Live DB State |
|---|---|---|---|
| 7–39 | 27 × `ALTER TABLE IF EXISTS "<Table>" ENABLE ROW LEVEL SECURITY;` (`User`, `CenterGroup`, `UserSession`, `Course`, `CourseEnrollment`, `Lesson`, `LessonQuiz`, `VideoProgress`, `VideoUpload`, `Assessment`, `AssessmentAttempt`, `ExternalExamAttempt`, `TemporaryAsset`, `Exam`, `ExamAttempt`, `ExamViolation`, `Homework`, `Submission`, `QuestionBank`, `StudentRiskHistory`, `Attendance`, `Payment`, `Notification`, `ChatSession`, `ChatMessage`, `SavedMathSolution`, `DailyPlatformStats`) | **RLS Enable** (does NOT set `FORCE ROW LEVEL SECURITY`) | **NOT APPLIED** (`relrowsecurity = false` on all 27) |
| 43–52 | `DO $$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role; END IF; IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'postgres') THEN GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres; END IF; END $$;` | **Conditional `GRANT`** (no-op on `ox_digital_disposable_verify` because neither `service_role` nor `postgres` exists) | **NOT APPLIED** (safe no-op if executed on disposable DB) |
| — | `CREATE POLICY`, `REVOKE`, Role/Ownership changes, Functions, Triggers, Data modifications | **NONE** (0 statements) | N/A |

## 2. `packages/database/prisma/migrations/20261026_processed_media/migration.sql`
- **SHA-256:** `F74ED2697B2AA76C7CE7F3706AFB2DA7179692A923F81A4B6F3489CA0D486CE4` (66 lines, 2,615 bytes)

| Lines | Statement(s) | Exact Effect Classification | Live DB State |
|---|---|---|---|
| 2, 5 | `CREATE TYPE "MediaSourceType" ...`, `CREATE TYPE "ProcessedMediaStatus" ...` | **Table/Enum DDL** | **APPLIED** |
| 8–9 | `ALTER TABLE "Lesson" ADD COLUMN "activeMediaId" TEXT, ADD COLUMN "mediaGeneration" INTEGER NOT NULL DEFAULT 0;` | **Table DDL** | **APPLIED** |
| 12–39 | `CREATE TABLE "ProcessedMedia" (...)` | **Table DDL** | **APPLIED** |
| 42–57 | 6 × `CREATE [UNIQUE] INDEX` on `ProcessedMedia` and `Lesson` | **Index DDL** | **APPLIED** |
| 60, 63 | 2 × `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` | **Constraint DDL** | **APPLIED** |
| 66 | `ALTER TABLE IF EXISTS "ProcessedMedia" ENABLE ROW LEVEL SECURITY;` | **RLS Enable** (no `FORCE`) | **NOT APPLIED** (`relrowsecurity = false`) |
| — | `CREATE POLICY`, `GRANT`/`REVOKE`, Role/Ownership changes, Functions, Triggers, Data modifications | **NONE** (0 statements) | N/A |
