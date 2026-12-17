# Phase 2.0.1 — Master Findings Register

| Finding ID | Original Requirement | Implementation Evidence | Independent Method | Severity | Final Status | Remaining Limitation |
|---|---|---|---|---|---|---|
| **NF-01** | Global `<Toaster />` in `App.tsx` | `App.tsx:2,34` | Source + Vitest + build | N/A | **VERIFIED CLOSED** | None |
| **NF-02** | `GET /api/courses/uploads` route order & auth | `course.routes.ts:78-79` | Source + Vitest + Live API (`200`/`403`) | N/A | **VERIFIED CLOSED** | None |
| **NF-03** | `FinancialRestrictedPage` redirect loop | `FinancialRestrictedPage.tsx:46,60-61` | Source + Vitest | N/A | **VERIFIED CLOSED** | Vitest only (not live browser) |
| **NF-04** | `AccountantReportsPage` `edu-user` key | `AccountantReportsPage.tsx:269-289` | Source + Vitest + Live screenshot | N/A | **VERIFIED CLOSED** | None |
| **NF-05** | `ProtectedRoute` `ONLINE_STUDENT` restriction | `ProtectedRoute.tsx:20-26` | Source + Vitest | N/A | **VERIFIED CLOSED** | Vitest only (not live browser) |
| **NF-06** | `RiskDetectionPage` dynamic stats & buttons | `RiskDetectionPage.tsx:23-33,49-56,110-139,214-293` | Source + Vitest + Live screenshot | **MEDIUM** | **PARTIALLY VERIFIED** | `"رسالة"`/`"ولي الأمر"` navigate contextlessly to generic `StudentsPage`; no API error alert |
| **NF-07** | `ChatbotManagementPage` inert KB button | `ChatbotManagementPage.tsx:11-25,43-52,117-122` | Source + Vitest + Live screenshot | LOW note | **VERIFIED CLOSED** | Missing API error alert & `conversations` empty text |
| **NF-08** | `SharedLayout` global search | `SharedLayout.tsx:290-343` | Source + Live browser E2E | N/A | **VERIFIED CLOSED** | None |
| **NF-09** | `TeacherExamsPage` finished exam report | `TeacherExamsPage.tsx:339-350,727-742` | Source + static test | LOW note | **VERIFIED CLOSED** | Not rendered/clicked in component or browser test |
| **NF-11** | Matching local stop script for `start server.bat` | `start server.bat`, `stop_server.bat:31,41-42,53-72` | Source inspection + prior test ref | N/A | **VERIFIED CLOSED** | None |
| **LOW-03** | Online student sidebar link for offline records | `StudentOnlineDashboard.tsx:4,31,70` | Source + Live browser + 3 PNGs | N/A | **VERIFIED CLOSED** | None |
| **LOW-04** | `updateLesson` quiz ownership check pre-write | `course.controller.ts:1491-1503` | Source + Vitest | N/A | **VERIFIED CLOSED** | None |
| **LOW-05** | `getLessons` `course.deletedAt: null` | `course.controller.ts:766,779-783,790-794` | Source + Vitest | N/A | **VERIFIED CLOSED** | None |
| **LOW-06** | Course card lock state & `_count.lessons` | `course.controller.ts:281-291,1085-1091`, `CourseDetailsPage.tsx:55` | Source + Vitest | **MEDIUM** | **PARTIALLY VERIFIED** | `getCourses` still returns unfiltered Prisma `c._count.lessons` alongside `totalLessons` |
