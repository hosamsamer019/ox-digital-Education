# Live RLS Table-by-Table Matrix (`ox_digital_disposable_verify`)

Verified read-only from `pg_class`, `pg_namespace`, `pg_policies`, and `information_schema.role_table_grants` under `BEGIN TRANSACTION READ ONLY;`.

| # | Table Name | Source Migration | Owner | `relrowsecurity` | `relforcerowsecurity` | `pg_policies` Count | Non-Owner / PUBLIC Grants |
|---|---|---|---|---|---|---|---|
| 1 | `Assessment` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 2 | `AssessmentAttempt` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 3 | `Attendance` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 4 | `CenterGroup` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 5 | `ChatMessage` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 6 | `ChatSession` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 7 | `Course` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 8 | `CourseEnrollment` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 9 | `DailyPlatformStats` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 10 | `Exam` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 11 | `ExamAttempt` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 12 | `ExamViolation` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 13 | `ExternalExamAttempt` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 14 | `Homework` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 15 | `Lesson` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 16 | `LessonQuiz` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 17 | `Notification` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 18 | `Payment` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 19 | `ProcessedMedia` | `20261026_processed_media` | `ox_verify` | `false` | `false` | `0` | None |
| 20 | `QuestionBank` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 21 | `SavedMathSolution` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 22 | `StudentRiskHistory` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 23 | `Submission` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 24 | `TemporaryAsset` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 25 | `User` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 26 | `UserSession` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 27 | `VideoProgress` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
| 28 | `VideoUpload` | `20261001_enable_rls` | `ox_verify` | `false` | `false` | `0` | None |
