# Phase 2.6 — Course & Curriculum UX + Course Cover Image Audit

Strictly read-only usability audit of `apps/frontend/src/`, `packages/database/prisma/schema.prisma`, and `services/course-service/src/controllers/course.controller.ts` under the approved 1-branch, 1-teacher, existing-roles architecture.

---

## 1. Course Cover Image Audit (Section 8 — `0 / 5` Passing)

- **Schema & API Gap:** `model Course` (`schema.prisma:262-295`), `courseCreateSchema`/`courseUpdateSchema` (`course.controller.ts:29-57`), and `CreateCourseData` (`course.service.ts:4-13`) have **zero** cover image field (`coverImageUrl` / `thumbnailUrl` does not exist).
- **Five-Point Evaluation:**
  1. **Selected during course creation?** **NO** (`TeacherCoursesPage.tsx:645-730`, `CoursesManagementPage.tsx:545-706`).
  2. **Previewed before saving?** **NO** (no image input or preview component).
  3. **Changed later (course edit)?** **NO** (`TeacherCoursesPage.tsx:1051-1137`, `CoursesManagementPage.tsx:545-706`).
  4. **Displayed consistently across responsive layouts?** **NO** — `student-online/CoursesPage.tsx:240` (`h-40`), `student-center/CoursesPage.tsx:260` (`h-44`), `student-online/StudentHomePage.tsx:511` (`h-32`, ignores `course.thumbnail`), `TeacherCoursesPage.tsx:520` (gradient + `'📚'`), `CoursesManagementPage.tsx:402` (no visual slot). None use `aspect-[16/9]`.
  5. **Replaced with a safe fallback when missing/broken?** **PARTIAL / UNSAFE** — raw `<img src={course.thumbnail} />` (`student-online/CoursesPage.tsx:242,315`, `student-center/CoursesPage.tsx:263,356`) has **no `onError` fallback** (unused `ImageWithFallback.tsx` exists in repo), and `LessonsPage.tsx:47` / `videoUtils.ts:106` hardcode external Unsplash URLs.

---

## 2. Student Registration, Enrollment & Curriculum UX Findings

| Priority | Severity | Area | Finding & Exact Source Location |
|---|---|---|---|
| **P0** | **High (UX)** | Paid Course Enrollment | `student-online/CoursesPage.tsx:78-89` & `student-center/CoursesPage.tsx:78-89`: HTTP `402 PAYMENT_REQUIRED` triggers raw native `window.alert("Payment required before enrolling in this paid course")` in English with no Arabic branch-payment instructions or link to `/subscriptions`. Paid (`price > 0`) and free course cards show the identical `"التسجيل في المقرر"` CTA. |
| **P0** | **High (UX)** | Locked Lesson Progression | `student-online/CourseDetailsPage.tsx:166-227` & `student-center/CourseDetailsPage.tsx:164-218`: Locked (`SCHEDULED` / `PREREQUISITE_LOCKED`) lesson rows remain clickable; online view still shows a red `"مشاهدة الآن"` button on locked lessons; neither view displays the lock reason (Cairo publish date or prerequisite exam/score). |
| **P0** | **High (UX)** | Course Cover Image | Missing end-to-end across Prisma, backend API, Teacher/Admin forms, and student cards (`0 / 5` criteria met). |
| **P1** | **Medium** | First-Time Student Onboarding | `App.tsx:68` silently redirects `/register` -> `/login`. `LoginPage.tsx:239-400` gives no Arabic explanation that student accounts are created/activated by the teacher/center administration. |
| **P1** | **Medium** | Light-Mode Contrast Bug | `student-online/CoursesPage.tsx:337` renders course price in `text-slate-200` on white (`bg-white`), making it nearly invisible in light mode; `StudentSubscriptionsPage.tsx:35-89` lacks `dark:` variants. |
| **P1** | **Medium** | Teacher/Admin Form Parity & Preview | `TeacherCoursesPage.tsx` omits `description`/`status` on create/edit, drops grade fields on edit (`lines 569-574`), hardcodes `'٤.٧ ⭐'` (`line 490`), and opens `/student/online/videos/:id` (`line 628`, blocked by `ProtectedRoute` for teachers). `CoursesManagementPage.tsx` omits `academicLevel`/`gradeLevel`. |
| **P2** | **Low** | RTL / Localization / Mobile | Hardcoded `dir="rtl"` on 10+ pages ignores `LanguageContext.isRtl`; raw `&bull;` / `&copy;` entities rendered literally in `FinancialRestrictedPage.tsx:255`; every lesson displays `"غير محدد"` duration (`CourseDetailsPage.tsx:53`); mobile tab bars lack `overflow-x-auto` and lesson rows lack `flex-col sm:flex-row`. |
