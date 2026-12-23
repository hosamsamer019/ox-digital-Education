# Phase 2.1 — Backend Remediation Report

**Date:** 2026-12-17

---

## 1. `services/analytics-service/src/controllers/analytics.controller.ts` (`DEF-01`, `DEF-02`, `DEF-03`)

- **`getAdminAnalytics` (L174–188):** Replaced `include: { exams: { include: { attempts: true } } }` with explicit `select: { id: true, title: true, exams: { select: { attempts: { select: { score: true } } } } }`. Prevents Prisma P2022 on missing `Course.order` and eliminates unnecessary fetching of `Exam.questions` and `ExamAttempt.answers`.
- **`getTeacherAnalytics` (L409–421):** Replaced `include` with explicit `select: { id: true, title: true, enrollments: { select: { studentId: true } }, exams: { select: { attempts: { select: { studentId: true, score: true } } } } }`.
- **`getRiskAnalytics` (L759–764):** Replaced `enrollments: { where: { course: teacherCourseFilter }, include: { course: true } }` with `select: { course: { select: { id: true, title: true } } }`.

## 2. `services/user-service/src/controllers/user.controller.ts` (`DEF-04`)

- **`getRisks` (L26–66):** Replaced nested `include` on `student`, `course`, `lessons`, and `exams` with explicit `select` covering only the fields used (`student.{id, name, attendances}`, `course.{id, title}`, `lessons` filtered by `deletedAt: null` with `{id, title, progress}`, `exams.{id, title, attempts}`). Prevents P2022 on `Course.order` and `Lesson.*`, and eliminates prior `User.password` over-fetching.

## 3. `services/user-service/src/controllers/brdSubscription.controller.ts` (`DEF-05`)

- Replaced all unbound `this.` calls (`L2270`, `L2293`, `L2412`) with `BrdSubscriptionController.*`, eliminating the guaranteed HTTP 500 `TypeError` when Express invokes `uploadProfilePicture` without a receiver.
- Guarded `'/app/storage/avatars'` candidate directory with `if (process.platform !== 'win32')` so Windows local development stores avatars inside the workspace instead of `D:\app\storage\avatars`.
- Hardened write path with sanitized `safeUserId` and explicit canonical directory containment check (`filePath.startsWith(canonicalUploadDir + path.sep)`).

## 4. New Backend Unit Regression Tests

- `services/analytics-service/test/phase2_1_runtime_stabilization.test.ts` (3 tests, **PASS**)
- `services/user-service/test/phase2_1_runtime_stabilization.test.ts` (3 tests, **PASS**)
