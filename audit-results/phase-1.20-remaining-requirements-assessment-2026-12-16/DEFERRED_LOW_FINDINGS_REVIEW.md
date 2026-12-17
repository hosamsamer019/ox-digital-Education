# Phase 1.20 — Deferred Low Findings Review (`LOW-03`..`LOW-06`)

All 4 findings were formally deferred in `OWNER_ACCEPTANCE_RECORD_PHASE_1_18.md` without reopening Phase 1.18.

| ID | Affected File | Exact Defect | Recommended Treatment |
|---|---|---|---|
| **LOW-03** | `apps/frontend/src/app/components/student-online/StudentOnlineDashboard.tsx:24-35,69` | `/student/online/offline-records` route mounted without a sidebar menu link. | **Include in Proposed Phase 2.0 (Maintenance)** — 1-line sidebar addition if online students should view offline center exams, or confirm intentional omission. |
| **LOW-04** | `services/course-service/src/controllers/course.controller.ts:1486-1532` | `updateLesson` persists scalar lesson fields before rejecting foreign `quiz.id` with `403`. | **Include in Proposed Phase 2.0 (Maintenance)** — Move `existingQuizIdSet` validation above `db.lesson.update` (or wrap in `$transaction`) for strict atomicity. |
| **LOW-05** | `services/course-service/src/controllers/course.controller.ts:751-795` | `getLessons` filters `lesson.deletedAt: null` without `course: { deletedAt: null }`. | **Include in Proposed Phase 2.0 (Maintenance)** — Add `deletedAt: null` to parent course filter for defensive consistency. |
| **LOW-06** | `student-{online,center}/CourseDetailsPage.tsx:55`, `course.controller.ts:1085` | Hardcoded `locked: false` on course lesson cards (server lock still enforced on click) + Prisma `_count.lessons` left alongside corrected `totalLessons`. | **Include in Proposed Phase 2.0 (Maintenance)** — Map `locked: Boolean(l.isLocked)` on cards and align `_count.lessons` with `mappedLessons.length`. |

**Verdict:** All 4 are small, zero-risk, non-financial fixes that fit cleanly into **Proposed Phase 2.0** alongside `NF-01..NF-09`. None require reopening Phase 1.18.
