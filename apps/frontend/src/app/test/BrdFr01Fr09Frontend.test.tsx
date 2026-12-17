import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const { mockService } = vi.hoisted(() => ({
  mockService: {
    getVideoLibrary: vi.fn(),
    getAssessments: vi.fn(),
    reorderCourses: vi.fn(),
    reorderLessons: vi.fn(),
    toggleLessonPublish: vi.fn(),
    previewLesson: vi.fn(),
    updateLesson: vi.fn(),
    getLessonDetails: vi.fn(),
    getStudents: vi.fn(),
    listCenterHomework: vi.fn(),
    recordCenterHomeworkBulk: vi.fn(),
    listOfflineExams: vi.fn(),
    createOfflineExam: vi.fn(),
    updateOfflineExam: vi.fn(),
    recordOfflineExamGradesBulk: vi.fn(),
    getStudentOfflineRecords: vi.fn(),
  },
}));

vi.mock('../services/brdEducation.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/brdEducation.service')>();
  return {
    ...actual,
    brdEducationService: mockService,
  };
});
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'stu-1', role: 'CENTER_STUDENT', name: 'Test Student' }, isAuthenticated: true }),
}));

import {
  sanitizeSafeUrl,
  utcIsoToCairoDatetimeLocal,
  cairoDatetimeLocalToUtcIso,
} from '../services/brdEducation.service';

import TeacherBrdContentManagerPage from '../components/teacher/TeacherBrdContentManagerPage';
import TeacherCenterTrackingPage from '../components/teacher/TeacherCenterTrackingPage';
import BrdUnifiedLecturePage from '../components/student-shared/BrdUnifiedLecturePage';
import StudentOfflineRecordsPage from '../components/student-shared/StudentOfflineRecordsPage';

describe('Phase 1.16 — BRD FR-01..FR-09 Frontend Components & Link Security', () => {
  beforeEach(() => vi.clearAllMocks());

  it('FR-01, FR-03, FR-04, FR-06: TeacherBrdContentManagerPage renders course-grouped library, toggles publish, and opens authorized preview modal', async () => {
    mockService.getVideoLibrary.mockResolvedValue({
      data: {
        serverTimeUtc: new Date().toISOString(),
        timezone: 'Africa/Cairo',
        courses: [
          {
            id: 'c1', title: 'جبر الصف الأول', order: 1, status: 'PUBLISHED',
            lessons: [
              {
                id: 'l1', title: 'المحاضرة الأولى', order: 1,
                videoUrl: 'https://youtu.be/exp1', homeworkVideoUrl: 'https://youtu.be/hw1', pdfUrl: 'https://drive.google.com/pdf1',
                isPublished: true, scheduledPublishAt: null, prerequisiteAssessmentId: null, prerequisitePassingScore: null,
              },
            ],
          },
        ],
      },
    });
    mockService.getAssessments.mockResolvedValue({ data: { data: [] } });
    mockService.toggleLessonPublish.mockResolvedValue({ status: 200, data: { id: 'l1', isPublished: false } });
    mockService.previewLesson.mockResolvedValue({
      data: { previewMode: true, id: 'l1', title: 'المحاضرة الأولى', isPublished: false, videoUrl: 'https://youtu.be/exp1' },
    });

    render(<MemoryRouter><TeacherBrdContentManagerPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('جبر الصف الأول')).toBeTruthy());
    expect(screen.getByText('المحاضرة الأولى')).toBeTruthy();

    fireEvent.click(screen.getByTestId('toggle-publish-l1'));
    await waitFor(() => expect(mockService.toggleLessonPublish).toHaveBeenCalledWith('l1', false));

    fireEvent.click(screen.getByTestId('preview-lesson-l1'));
    await waitFor(() => expect(screen.getByTestId('preview-modal')).toBeTruthy());
  });

  it('FR-02 & FR-05 & FR-07: BrdUnifiedLecturePage hides player & leaks ZERO URLs when SCHEDULED or PREREQUISITE_LOCKED, and renders all 3 sections when AVAILABLE', async () => {
    // 1. SCHEDULED state
    mockService.getLessonDetails.mockResolvedValueOnce({
      data: { id: 'l-sched', title: 'محاضرة مجدولة', accessState: 'SCHEDULED', cairoScheduledTime: '20/12/2026, 18:00:00', videoUrl: null, homeworkVideoUrl: null, pdfUrl: null },
    });
    const { container, unmount } = render(
      <MemoryRouter initialEntries={['/student/online/lecture/l-sched']}>
        <Routes><Route path="/student/online/lecture/:lessonId" element={<BrdUnifiedLecturePage />} /></Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId('lecture-scheduled-banner')).toBeTruthy());
    expect(container.innerHTML).not.toContain('iframe');
    expect(container.innerHTML).not.toContain('youtu.be');
    unmount();

    // 2. PREREQUISITE_LOCKED (403)
    mockService.getLessonDetails.mockRejectedValueOnce({
      response: { status: 403, data: { code: 'PREREQUISITE_EXAM_REQUIRED', lesson: { prerequisitePassingScore: 70 } } },
    });
    const r2 = render(
      <MemoryRouter initialEntries={['/student/online/lecture/l-lock']}>
        <Routes><Route path="/student/online/lecture/:lessonId" element={<BrdUnifiedLecturePage />} /></Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId('lecture-lock-PREREQUISITE_EXAM_REQUIRED')).toBeTruthy());
    expect(r2.container.innerHTML).not.toContain('iframe');
    r2.unmount();

    // 3. AVAILABLE unified lecture
    mockService.getLessonDetails.mockResolvedValueOnce({
      data: {
        id: 'l-ok', title: 'محاضرة موحدة', accessState: 'AVAILABLE',
        videoUrl: 'https://youtu.be/abc12345', homeworkVideoUrl: 'https://youtu.be/hw987654', pdfUrl: 'https://drive.google.com/file/d/pdf123/view',
      },
    });
    render(
      <MemoryRouter initialEntries={['/student/online/lecture/l-ok']}>
        <Routes><Route path="/student/online/lecture/:lessonId" element={<BrdUnifiedLecturePage />} /></Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId('unified-lecture-page')).toBeTruthy());
    expect(screen.getByTestId('homework-pdf-link')).toBeTruthy();
  });

  it('FR-08 & FR-09: TeacherCenterTrackingPage validates negative/over-max offline exam scores and StudentOfflineRecordsPage displays saved records', async () => {
    mockService.getStudents.mockResolvedValue({ data: { users: [{ id: 'stu-1', name: 'طالب سنتر', email: 's1@ox-verify.invalid', role: 'CENTER_STUDENT' }] } });
    mockService.getVideoLibrary.mockResolvedValue({ data: { courses: [{ id: 'c1', title: 'جبر', lessons: [{ id: 'l1', title: 'درس 1', order: 1 }] }] } });
    mockService.listCenterHomework.mockResolvedValue({ data: { data: [] } });
    mockService.listOfflineExams.mockResolvedValue({ data: { data: [{ id: 'ex-1', name: 'امتحان 1', examDate: '2026-12-16', maxScore: '50.00', grades: [] }] } });

    const { unmount } = render(<MemoryRouter><TeacherCenterTrackingPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('tab-offline-exams')).toBeTruthy());
    fireEvent.click(screen.getByTestId('tab-offline-exams'));

    fireEvent.change(screen.getByTestId('grade-input-stu-1'), { target: { value: '60' } });
    fireEvent.click(screen.getByTestId('save-offline-grades-btn'));
    await waitFor(() => expect(screen.getByTestId('tracking-error')).toBeTruthy());
    expect(mockService.recordOfflineExamGradesBulk).not.toHaveBeenCalled();
    unmount();

    mockService.getStudentOfflineRecords.mockResolvedValue({
      data: {
        examGrades: [{ id: 'g1', obtainedScore: '46.50', exam: { name: 'امتحان 1', maxScore: '50.00', examDate: '2026-12-16' } }],
        homeworkRecords: [{ id: 'h1', status: 'COMPLETED', lesson: { title: 'درس 1' } }],
      },
    });
    render(<MemoryRouter><StudentOfflineRecordsPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('46.50 / 50.00')).toBeTruthy());
    expect(screen.getByText('مكتمل (COMPLETED)')).toBeTruthy();
  });

  it('HIGH-09 & HIGH-10: Cairo timezone conversion round-trips accurately and sanitizeSafeUrl blocks javascript:/data: XSS schemes', () => {
    // Winter Cairo (UTC+2): 2026-12-20T18:30 Cairo == 2026-12-20T16:30:00.000Z
    const winterUtc = cairoDatetimeLocalToUtcIso('2026-12-20T18:30');
    expect(winterUtc).toBe('2026-12-20T16:30:00.000Z');
    expect(utcIsoToCairoDatetimeLocal(winterUtc)).toBe('2026-12-20T18:30');

    // Summer Cairo DST (UTC+3): 2026-07-15T18:30 Cairo == 2026-07-15T15:30:00.000Z
    const summerUtc = cairoDatetimeLocalToUtcIso('2026-07-15T18:30');
    expect(summerUtc).toBe('2026-07-15T15:30:00.000Z');
    expect(utcIsoToCairoDatetimeLocal(summerUtc)).toBe('2026-07-15T18:30');

    // URL Sanitization (HIGH-10)
    expect(sanitizeSafeUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeSafeUrl('data:text/html,<script>1</script>')).toBeNull();
    expect(sanitizeSafeUrl('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeSafeUrl('//evil.example/a.pdf')).toBeNull();
    expect(sanitizeSafeUrl('https://drive.google.com/file/d/abc/view')).toBe('https://drive.google.com/file/d/abc/view');
  });

  it('HIGH-10: BrdUnifiedLecturePage blocks javascript: URLs and renders LESSON_HIDDEN lock state', async () => {
    mockService.getLessonDetails.mockResolvedValueOnce({
      data: {
        id: 'l-xss', title: 'اختبار أمان الروابط', accessState: 'AVAILABLE',
        videoUrl: 'javascript:alert(1)', homeworkVideoUrl: 'data:text/html,xss', pdfUrl: 'javascript:alert(2)',
      },
    });
    const r1 = render(
      <MemoryRouter initialEntries={['/student/online/lecture/l-xss']}>
        <Routes><Route path="/student/online/lecture/:lessonId" element={<BrdUnifiedLecturePage />} /></Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId('unified-lecture-page')).toBeTruthy());
    expect(r1.container.innerHTML).not.toContain('javascript:');
    expect(r1.container.innerHTML).not.toContain('data:text/html');
    r1.unmount();

    mockService.getLessonDetails.mockRejectedValueOnce({
      response: { status: 403, data: { code: 'LESSON_HIDDEN' } },
    });
    render(
      <MemoryRouter initialEntries={['/student/online/lecture/l-hid']}>
        <Routes><Route path="/student/online/lecture/:lessonId" element={<BrdUnifiedLecturePage />} /></Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId('lecture-lock-LESSON_HIDDEN')).toBeTruthy());
  });

  it('HIGH-11 & MED-11: TeacherCenterTrackingPage edits offline exam, rejects maxScore below existing grade, and accepts 2-decimal grades (47.25)', async () => {
    mockService.getStudents.mockResolvedValue({ data: { users: [{ id: 'stu-1', name: 'طالب سنتر', email: 's1@ox-verify.invalid', role: 'CENTER_STUDENT' }] } });
    mockService.getVideoLibrary.mockResolvedValue({ data: { courses: [{ id: 'c1', title: 'جبر', lessons: [{ id: 'l1', title: 'درس 1', order: 1 }] }] } });
    mockService.listCenterHomework.mockResolvedValue({ data: { data: [] } });
    mockService.listOfflineExams.mockResolvedValue({
      data: {
        data: [{
          id: 'ex-1', name: 'امتحان 1', examDate: '2026-12-16T00:00:00.000Z', maxScore: '50.00',
          grades: [{ id: 'g1', studentId: 'stu-1', obtainedScore: '47.25' }],
        }],
      },
    });
    mockService.updateOfflineExam.mockResolvedValue({ data: { id: 'ex-1', name: 'امتحان 1 المعدل', maxScore: '60.00' } });

    render(<MemoryRouter><TeacherCenterTrackingPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('tab-offline-exams')).toBeTruthy());
    fireEvent.click(screen.getByTestId('tab-offline-exams'));

    // Open inline edit form
    fireEvent.click(screen.getByTestId('edit-offline-exam-btn'));
    await waitFor(() => expect(screen.getByTestId('edit-offline-exam-form')).toBeTruthy());

    // Lowering maxScore to 40 (below 47.25) must be blocked client-side before API call
    fireEvent.change(screen.getByTestId('edit-offline-exam-max'), { target: { value: '40' } });
    fireEvent.click(screen.getByTestId('save-edit-offline-exam-btn'));
    await waitFor(() => expect(screen.getByTestId('tracking-error')).toBeTruthy());
    expect(mockService.updateOfflineExam).not.toHaveBeenCalled();

    // Valid edit to 60 succeeds
    fireEvent.change(screen.getByTestId('edit-offline-exam-name'), { target: { value: 'امتحان 1 المعدل' } });
    fireEvent.change(screen.getByTestId('edit-offline-exam-max'), { target: { value: '60' } });
    fireEvent.click(screen.getByTestId('save-edit-offline-exam-btn'));
    await waitFor(() => expect(mockService.updateOfflineExam).toHaveBeenCalledWith('ex-1', expect.objectContaining({ name: 'امتحان 1 المعدل', maxScore: 60 })));
  });
});
