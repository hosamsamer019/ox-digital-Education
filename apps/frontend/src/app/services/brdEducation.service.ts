import { courseApi, assessmentApi, userApi } from './api';

export type CenterHomeworkStatus = 'COMPLETED' | 'INCOMPLETE' | 'MISSING';

/**
 * HIGH-10: Centralized safe URL validator for React <a href> and media links.
 * Strictly allows https:, http:, or safe internal relative paths (/api/, /uploads/).
 * Rejects javascript:, data:, vbscript:, file:, protocol-relative //, and control characters.
 */
export function sanitizeSafeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  if (trimmed.startsWith('//')) return null;
  if (/^(\/api\/|\/uploads\/)/.test(trimmed)) {
    return trimmed.includes('..') ? null : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * HIGH-09: Convert an ISO UTC timestamp to an Africa/Cairo wall-clock string
 * suitable for <input type="datetime-local"> ("YYYY-MM-DDTHH:mm").
 */
export function utcIsoToCairoDatetimeLocal(isoUtc: string | null | undefined): string {
  if (!isoUtc) return '';
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

/**
 * HIGH-09: Convert an Africa/Cairo wall-clock string ("YYYY-MM-DDTHH:mm")
 * into an authoritative UTC ISO string, handling Cairo DST transitions (UTC+2 / UTC+3)
 * independently of the user's browser timezone.
 */
export function cairoDatetimeLocalToUtcIso(cairoLocal: string | null | undefined): string | null {
  if (!cairoLocal || !cairoLocal.trim()) return null;
  const m = cairoLocal.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s = '00'] = m;
  const targetUtcMs = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));

  // Iterative fixed-point offset resolution against Intl Africa/Cairo (handles DST exact boundary)
  let guess = targetUtcMs;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(new Date(guess));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    const hr = get('hour') === 24 ? 0 : get('hour');
    const renderedAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), hr, get('minute'), get('second'));
    const diff = targetUtcMs - renderedAsUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess).toISOString();
}

export interface BrdVideoLibraryLesson {
  id: string;
  title: string;
  order: number;
  videoUrl: string | null;
  homeworkVideoUrl: string | null;
  pdfUrl: string | null;
  isPublished: boolean;
  scheduledPublishAt: string | null;
  cairoScheduledTime?: string | null;
  prerequisiteAssessmentId: string | null;
  prerequisitePassingScore: number | string | null;
}

export interface BrdVideoLibraryCourse {
  id: string;
  title: string;
  order: number;
  status: string;
  lessons: BrdVideoLibraryLesson[];
}

export interface BrdVideoLibraryResponse {
  serverTimeUtc: string;
  timezone: string;
  courses: BrdVideoLibraryCourse[];
}

export interface OfflineExamItem {
  id: string;
  name: string;
  examDate: string;
  maxScore: string | number;
  grades?: Array<{
    id: string;
    studentId: string;
    obtainedScore: string | number;
    notes?: string | null;
    student?: { id: string; name: string; email: string };
  }>;
}

export const brdEducationService = {
  // FR-01: Custom Ordering
  reorderCourses: (items: Array<{ id: string; order: number }>) =>
    courseApi.put('/reorder', { items }),

  reorderLessons: (courseId: string, items: Array<{ id: string; order: number }>) =>
    courseApi.put(`/${courseId}/lessons/reorder`, { items }),

  // FR-02, FR-03: Categorized Video Library & Unified Lesson Update
  getVideoLibrary: (courseId?: string) =>
    courseApi.get<BrdVideoLibraryResponse>('/video-library', {
      params: courseId ? { courseId } : undefined,
    }),

  updateLesson: (lessonId: string, data: {
    title?: string;
    order?: number;
    videoUrl?: string | null;
    homeworkVideoUrl?: string | null;
    pdfUrl?: string | null;
    isPublished?: boolean;
    scheduledPublishAt?: string | null;
    prerequisiteAssessmentId?: string | null;
    prerequisitePassingScore?: number | null;
  }) => courseApi.put(`/lessons/${lessonId}`, data),

  // FR-04: Manual Publish/Hide Toggle
  toggleLessonPublish: (lessonId: string, isPublished: boolean) =>
    courseApi.patch(`/lessons/${lessonId}/publish-toggle`, { isPublished }),

  // FR-06: Authorized Admin/Teacher Video Preview
  previewLesson: (lessonId: string) =>
    courseApi.get(`/lessons/${lessonId}/preview`),

  // Student Unified Lesson Read
  getLessonDetails: (lessonId: string) =>
    courseApi.get(`/lessons/${lessonId}`),

  // Assessments list (for FR-07 prerequisite selector)
  getAssessments: (courseId?: string) =>
    assessmentApi.get('/', { params: courseId ? { courseId } : undefined }),

  // Students list (for FR-08 & FR-09 search/entry) — userApi baseURL is already /api/users
  getStudents: (search?: string) =>
    userApi.get('/', { params: { limit: 100, ...(search?.trim() ? { search: search.trim() } : {}) } }),

  // FR-08: Offline Center Homework Tracking
  recordCenterHomeworkBulk: (
    records: Array<{ studentId: string; lessonId: string; status: CenterHomeworkStatus; notes?: string }>,
    allowOverwrite = true
  ) => courseApi.post('/center-homework/bulk', { records, allowOverwrite }),

  listCenterHomework: (params?: { studentId?: string; lessonId?: string; search?: string }) =>
    courseApi.get('/center-homework', { params }),

  // FR-09: Offline Center Exams & Grades
  listOfflineExams: () =>
    courseApi.get<{ data: OfflineExamItem[]; total: number }>('/offline-exams'),

  createOfflineExam: (data: { name: string; examDate: string; maxScore: number }) =>
    courseApi.post('/offline-exams', data),

  updateOfflineExam: (examId: string, data: { name?: string; examDate?: string; maxScore?: number }) =>
    courseApi.put(`/offline-exams/${examId}`, data),

  recordOfflineExamGradesBulk: (
    examId: string,
    grades: Array<{ studentId: string; obtainedScore: number; notes?: string }>,
    allowOverwrite = true
  ) => courseApi.post(`/offline-exams/${examId}/grades/bulk`, { grades, allowOverwrite }),

  getStudentOfflineRecords: (studentId: string) =>
    courseApi.get(`/offline-exams/student/${studentId}`),
};
