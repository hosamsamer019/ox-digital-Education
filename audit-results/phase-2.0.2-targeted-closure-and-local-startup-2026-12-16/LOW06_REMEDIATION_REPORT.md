# Phase 2.0.2 — LOW-06 Remediation Report

**Finding:** `LOW-06` — Consistent authoritative lesson counts across course listing and detail APIs  
**Status:** `CLOSED (VERIFIED)`

---

## 1. Problem Identified in Phase 2.0.1 Independent Audit

In `services/course-service/src/controllers/course.controller.ts`:
- `getCourses` computed the authoritative post-filter lesson count (`totalLessons` / `lessonsCount`) by excluding soft-deleted lessons (`deletedAt !== null`) and, for students, unpublished lessons (`isPublished === false`), **but** returned Prisma's raw unfiltered `_count.lessons` alongside it.
- Any UI consumer reading `course._count.lessons` could therefore display a higher lesson count than `totalLessons`, `lessonsCount`, or `getCourseDetails`, causing card-vs-detail count mismatches.
- Similarly, `getAvailableCourses` queried `_count.lessons` without filtering `deletedAt: null` and `isPublished: true`, and did not expose consistent `totalLessons` / `lessonsCount` fields.

---

## 2. Exact Source-Code Changes

**Modified File:** `services/course-service/src/controllers/course.controller.ts`

1. **`getCourses` (lines 283–292):**
   - Overrode `_count` on every returned course object:
     ```ts
     _count: {
       ...(c._count || {}),
       lessons: courseTotalLessons,
     },
     ```
   - Guarantees `_count.lessons === totalLessons === lessonsCount === visibleLessons.length`, matching `getCourseDetails` for both student and staff/teacher/admin views while preserving `_count.enrollments` and all other `_count` keys.
2. **`getAvailableCourses` (lines 391–404):**
   - Scoped Prisma's `_count.select.lessons` with `{ where: { deletedAt: null, isPublished: true } }`.
   - Exposed `totalLessons` and `lessonsCount` aligned with `_count.lessons`.

---

## 3. Regression Test Coverage

**Modified Test File:** `services/course-service/phase2_0_stability_and_low_fixes.test.ts`

Added dedicated `LOW-06 (Phase 2.0.2)` unit test verifying that when a course contains:
- 1 published active lesson (`deletedAt: null, isPublished: true`),
- 1 unpublished lesson (`deletedAt: null, isPublished: false`), and
- 1 soft-deleted lesson (`deletedAt: Date`),
and Prisma's raw `_count.lessons` is `3`, `getCourses` returns for a student:
- `_count.lessons === 1`
- `totalLessons === 1`
- `lessonsCount === 1`
- `lessons.length === 1`
- `_count.enrollments` preserved intact.

Result: **20 / 20** tests PASS in `course-service` Vitest (`logs/course_vitest.log`).
