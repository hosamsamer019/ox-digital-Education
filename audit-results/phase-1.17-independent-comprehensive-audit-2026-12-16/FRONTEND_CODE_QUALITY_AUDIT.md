# Phase 1.17 — Frontend Code Quality Audit

## 1. Inspected Frontend Files
- `apps/frontend/src/app/services/brdEducation.service.ts`
- `apps/frontend/src/app/components/teacher/TeacherBrdContentManagerPage.tsx`
- `apps/frontend/src/app/components/teacher/TeacherCenterTrackingPage.tsx`
- `apps/frontend/src/app/components/student-shared/BrdUnifiedLecturePage.tsx`
- `apps/frontend/src/app/components/student-shared/StudentOfflineRecordsPage.tsx`
- `apps/frontend/src/app/components/teacher/TeacherDashboard.tsx`
- `apps/frontend/src/app/components/admin/AdminDashboard.tsx`
- `apps/frontend/src/app/components/student-online/StudentOnlineDashboard.tsx`
- `apps/frontend/src/app/components/student-online/CourseDetailsPage.tsx`
- `apps/frontend/src/app/components/student-center/StudentCenterDashboard.tsx`
- `apps/frontend/src/app/components/student-center/CourseDetailsPage.tsx`
- `apps/frontend/src/app/components/parent/ParentDashboard.tsx`

## 2. TypeScript & Production Build Verification
- **Frontend `npx tsc --noEmit --incremental false` (read-only verification run in Phase 1.17):** **FAILED (`EXIT=2`)**:
  ```text
  src/app/components/teacher/TeacherBrdContentManagerPage.tsx(226,13): error TS2322:
  Type '(silent?: boolean) => Promise<void>' is not assignable to type 'MouseEventHandler<HTMLButtonElement>'.
  ```
  Clicking the manual Refresh button passes a truthy `SyntheticEvent` as `silent`, suppressing the loading indicator AND failing strict TypeScript compilation (**HIGH-12**).
- **Frontend Production Build (`vite build`):** **NOT VERIFIED** — was not run in Phase 1.16, and intentionally not executed in read-only Phase 1.17 because it writes `dist/` build artifacts.
- **Course-Service `npx tsc --noEmit --incremental false` (read-only verification):** **PASSED (`EXIT=0`)**.

## 3. Critical/High Frontend Integration & Functional Defects
1. **HIGH-07 — Orphaned Unified Lecture Routes:** `StudentOnlineDashboard.tsx:68` and `StudentCenterDashboard.tsx:71` mount `/lecture/:lessonId`, but both `CourseDetailsPage.tsx` files (`student-online:169,215` and `student-center:167`) still navigate to `/videos/${lesson.id}`. Zero links across `apps/frontend/src` navigate to `/lecture/`.
2. **HIGH-08 — Parent Dashboard Completely Unwired:** `ParentDashboard.tsx:16-65`, `ParentChildrenPage.tsx`, and `ParentReportsPage.tsx` never mount, import, or link `StudentOfflineRecordsPage`, contradicting Phase 1.16's changelog.
3. **HIGH-09 — Cairo Timezone Corruption (`TeacherBrdContentManagerPage.tsx:161-187`):** `openEditModal` formats `scheduledPublishAt` via UTC `.toISOString().slice(0,16)` into `<input type="datetime-local">`, and `handleSaveLessonDetails` parses it in browser local time via `new Date(...).toISOString()`, silently shifting schedules by 2–3 hours on every edit in Cairo.
4. **HIGH-10 — Unsanitized `<a href>` XSS Vector:** `BrdUnifiedLecturePage.tsx:161,185,202` and `TeacherBrdContentManagerPage.tsx:592` pass raw `videoUrl`, `homeworkVideoUrl`, and `pdfUrl` into `<a href={...}>` without `https:`/`http:` protocol validation.
5. **HIGH-11 — Missing Offline Exam Edit UI:** `brdEducationService.updateOfflineExam` is defined (`brdEducation.service.ts:109-110`) but never called in `TeacherCenterTrackingPage.tsx`.

## 4. Medium React, State & UX Defects
- **MEDIUM-09 (`TeacherCenterTrackingPage.tsx:44-84`):** `loadAll` depends on `[selectedLessonId, selectedExamId]`, triggering full-page loading + 3 API fetches on every dropdown change and racing with `listCenterHomework`.
- **MEDIUM-10 (`TeacherCenterTrackingPage.tsx:33,41,96-97,128-130,188-196`):** `allowHwOverwrite` / `allowGradeOverwrite` default to `true`; when unchecked (`false`), existing pre-populated drafts are still submitted and rejected by backend.
- **MEDIUM-11 (`TeacherCenterTrackingPage.tsx`, `brdEducation.service.ts:90-91`):** `step="0.5"` blocks valid 2-decimal scores like `47.25`; `getStudents()` caps at 200 total users client-side; `examDate` resets to `''` after create; no `notes` input field.
- **MEDIUM-12 (`TeacherBrdContentManagerPage.tsx:116-145,324-331,408-416,506-517,585-589`):** No saving/dirty guard on `handleSaveLessonOrder`; no per-lesson in-flight lock on `handleTogglePublish`; preview modal renders `homeworkVideoUrl` as plain text (not playable/clickable); prerequisite dropdown does not filter by course.
- **MEDIUM-13 (`BrdUnifiedLecturePage.tsx:25-55`, `StudentOfflineRecordsPage.tsx:19-35`):** No `AbortController` / cancellation flag against out-of-order async responses.
- **LOW-03 (`StudentOnlineDashboard.tsx:24-35,69`):** Route `/student/online/offline-records` is mounted without a sidebar menu item.
