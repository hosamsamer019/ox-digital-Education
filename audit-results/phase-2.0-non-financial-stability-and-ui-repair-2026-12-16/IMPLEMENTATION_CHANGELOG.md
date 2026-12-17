# Phase 2.0 — Implementation Changelog

## Backend Modified Files
1. `services/course-service/src/routes/course.routes.ts` — Moved `GET /uploads` above `GET /:id` (`NF-02`).
2. `services/course-service/src/controllers/course.controller.ts` — Validated quiz ownership before `db.lesson.update` (`LOW-04`); added `course.deletedAt: null` in `getLessons` (`LOW-05`); aligned `_count.lessons` with post-filter `totalLessons` in `getCourseDetails` (`LOW-06`).

## Frontend Modified Files
3. `apps/frontend/src/app/App.tsx` — Mounted global `<Toaster position="top-center" richColors dir="rtl" />` (`NF-01`).
4. `apps/frontend/src/app/components/auth/FinancialRestrictedPage.tsx` — Used `AuthContext.updateUser({ financialAccessStatus: 'ACTIVE' })` before redirect (`NF-03`).
5. `apps/frontend/src/app/components/accountant/AccountantReportsPage.tsx` — Fixed `localStorage.getItem('edu-user')` (`NF-04`).
6. `apps/frontend/src/app/components/auth/ProtectedRoute.tsx` — Intercepted both `CENTER_STUDENT` and `ONLINE_STUDENT` when `RESTRICTED` (`NF-05`).
7. `apps/frontend/src/app/components/admin/RiskDetectionPage.tsx` — Replaced static percentages with dynamic stats, added Student Risk Profile modal, wired action buttons to valid `/admin/students` route (`NF-06`).
8. `apps/frontend/src/app/components/admin/ChatbotManagementPage.tsx` — Removed inert KB button, added honest read-only notice and working refresh button (`NF-07`).
9. `apps/frontend/src/app/components/shared/SharedLayout.tsx` — Wired global header search to role-scoped quick-navigation dropdown (`NF-08`).
10. `apps/frontend/src/app/components/teacher/TeacherExamsPage.tsx` — Wired completed exam report button to `handleViewResults(exam.id)` (`NF-09`).
11. `apps/frontend/src/app/components/student-online/StudentOnlineDashboard.tsx` — Added sidebar link for `/student/online/offline-records` (`LOW-03`).
12. `apps/frontend/src/app/components/student-online/CourseDetailsPage.tsx` — Mapped `locked` from backend `isLocked`/`accessState` (`LOW-06`).
13. `apps/frontend/src/app/components/student-center/CourseDetailsPage.tsx` — Mapped `locked` from backend `isLocked`/`accessState` (`LOW-06`).

## New Regression Test Files
14. `services/course-service/phase2_0_stability_and_low_fixes.test.ts` (**NEW**, 4 tests)
15. `apps/frontend/src/app/test/Phase20StabilityAndUiRepair.test.tsx` (**NEW**, 6 tests)
