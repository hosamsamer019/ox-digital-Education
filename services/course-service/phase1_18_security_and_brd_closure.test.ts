import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockDb, mockEnrollment, mockIoEmit } = vi.hoisted(() => {
  const dbObj: any = {
    $transaction: vi.fn(async (ops: any) => (Array.isArray(ops) ? Promise.all(ops) : ops(dbObj))),
    course: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(), update: vi.fn() },
    lesson: { findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    assessment: { findUnique: vi.fn(), findFirst: vi.fn() },
    assessmentAttempt: { findFirst: vi.fn() },
    user: { findFirst: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
    videoProgress: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    centerHomeworkRecord: { findUnique: vi.fn(), upsert: vi.fn(), findMany: vi.fn() },
    offlineCenterExam: { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    offlineCenterExamGrade: { findUnique: vi.fn(), findFirst: vi.fn(), upsert: vi.fn(), findMany: vi.fn() },
    processedMedia: { findUnique: vi.fn(), findFirst: vi.fn() },
  };
  return {
    mockDb: dbObj,
    mockEnrollment: vi.fn(async () => true),
    mockIoEmit: vi.fn(),
  };
});

vi.mock('../../packages/database/src/index.js', () => ({ db: mockDb }));
vi.mock('./src/utils/enrollment.js', () => ({ checkUserEnrollment: mockEnrollment }));
vi.mock('./src/socket.js', () => ({ io: { to: vi.fn(() => ({ emit: mockIoEmit })) } }));

import {
  evaluateLessonAccessForStudent,
  isSafeContentUrl,
  recordCenterHomework,
  createOfflineExam,
  updateOfflineExam,
  recordOfflineExamGrades,
} from './src/controllers/brdEducation.controller.js';
import {
  getCourses,
  getLessons,
  getCourseDetails,
  getLessonDetails,
  createLesson,
  deleteLesson,
  confirmTeacherCompletion,
  getStudentVideoAnalytics,
  generateLessonVideoTicket,
  streamLessonVideo,
  streamLessonHls,
} from './src/controllers/course.controller.js';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: undefined as any,
    redirectUrl: undefined as any,
    status(c: number) { this.statusCode = c; return this; },
    json(p: any) { this.body = p; return this; },
    redirect(u: string) { this.statusCode = 302; this.redirectUrl = u; return this; },
  };
  return res;
}

describe('Phase 1.18 Security & BRD Regression Matrix (CRIT-01..03, HIGH-01..06, MED-01..08)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnrollment.mockResolvedValue(true);
  });

  it('CRIT-01: GET /api/courses strips protected URLs for scheduled/locked lessons, omits hidden lessons, and denies PARENT/ACCOUNTANT/non-PM ADMIN', async () => {
    const future = new Date(Date.now() + 7200_000).toISOString();
    mockDb.course.findMany.mockResolvedValueOnce([{
      id: 'c1',
      title: 'Math',
      institutionId: 'inst-a',
      lessons: [
        { id: 'l-hidden', title: 'Hidden', isPublished: false, videoUrl: 'https://secret.test/h.mp4', pdfUrl: 'https://secret.test/h.pdf', deletedAt: null },
        { id: 'l-sched', title: 'Scheduled', isPublished: true, scheduledPublishAt: future, videoUrl: 'https://secret.test/s.mp4', pdfUrl: 'https://secret.test/s.pdf', deletedAt: null },
        { id: 'l-locked', title: 'Locked', isPublished: true, prerequisiteAssessmentId: 'asmt-1', prerequisitePassingScore: 70, videoUrl: 'https://secret.test/l.mp4', pdfUrl: 'https://secret.test/l.pdf', deletedAt: null },
      ],
    }]);
    mockDb.course.count.mockResolvedValueOnce(1);
    mockDb.assessmentAttempt.findFirst.mockResolvedValueOnce({ id: 'att-1', score: 40, status: 'GRADED' });

    const resStu = makeRes();
    await getCourses({ query: {}, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, resStu);
    expect(resStu.statusCode).toBe(200);
    const jsonStr = JSON.stringify(resStu.body);
    expect(jsonStr).not.toContain('secret.test');
    expect(resStu.body.data[0].lessons.map((l: any) => l.id)).toEqual(['l-sched', 'l-locked']);

    for (const forbiddenUser of [
      { userId: 'p1', role: 'PARENT', institutionId: 'inst-a' },
      { userId: 'acc1', role: 'ACCOUNTANT', institutionId: 'inst-a' },
      { userId: 'adm1', role: 'ADMIN', isPrimaryManager: false, institutionId: 'inst-a' },
    ]) {
      const resDeny = makeRes();
      await getCourses({ query: {}, user: forbiddenUser } as any, resDeny);
      expect(resDeny.statusCode).toBe(403);
    }
  });

  it('CRIT-02: GET /api/courses/lessons enforces FR-04/FR-05/FR-07 URL stripping and denies PARENT/ACCOUNTANT/non-PM ADMIN', async () => {
    const future = new Date(Date.now() + 7200_000).toISOString();
    mockDb.lesson.findMany.mockResolvedValueOnce([
      { id: 'l-sched', title: 'Scheduled', isPublished: true, scheduledPublishAt: future, videoUrl: 'https://secret.test/s2.mp4', pdfUrl: 'https://secret.test/s2.pdf', deletedAt: null, course: { title: 'Math' } },
    ]);
    mockDb.lesson.count.mockResolvedValueOnce(1);
    const resStu = makeRes();
    await getLessons({ query: {}, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, resStu);
    expect(resStu.statusCode).toBe(200);
    expect(JSON.stringify(resStu.body)).not.toContain('secret.test');
    expect(resStu.body.data[0].videoUrl).toBeNull();

    const resAcc = makeRes();
    await getLessons({ query: {}, user: { userId: 'acc1', role: 'ACCOUNTANT', institutionId: 'inst-a' } } as any, resAcc);
    expect(resAcc.statusCode).toBe(403);
  });

  it('CRIT-03: video-ticket, stream, and HLS reject hidden, scheduled, and prerequisite-locked lessons with 403', async () => {
    const future = new Date(Date.now() + 3600_000).toISOString();
    const gatedLesson = {
      id: 'l-gated',
      title: 'Gated',
      courseId: 'c1',
      videoUrl: 'https://secret.test/vid.mp4',
      isPublished: true,
      scheduledPublishAt: future,
      deletedAt: null,
      course: { institutionId: 'inst-a', teacherId: 't1' },
    };

    mockDb.lesson.findUnique.mockResolvedValue(gatedLesson);
    const stuUser = { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' };

    const resTicket = makeRes();
    await generateLessonVideoTicket({ params: { id: 'l-gated' }, user: stuUser } as any, resTicket);
    expect(resTicket.statusCode).toBe(403);
    expect(resTicket.body.ticket).toBeUndefined();

    const ticketUser = { ...stuUser, purpose: 'video-stream', lessonId: 'l-gated' };
    const resStream = makeRes();
    await streamLessonVideo({ params: { id: 'l-gated' }, headers: {}, user: ticketUser } as any, resStream);
    expect(resStream.statusCode).toBe(403);
    expect(resStream.redirectUrl).toBeUndefined();

    const resHls = makeRes();
    await streamLessonHls({ params: { id: 'l-gated', 0: 'master.m3u8' }, path: '/lessons/l-gated/hls/master.m3u8', user: ticketUser } as any, resHls);
    expect(resHls.statusCode).toBe(403);
  });

  it('HIGH-01: getCourseDetails and getLessonDetails deny PARENT/ACCOUNTANT/non-PM ADMIN', async () => {
    for (const badUser of [
      { userId: 'p1', role: 'PARENT', institutionId: 'inst-a' },
      { userId: 'acc1', role: 'ACCOUNTANT', institutionId: 'inst-a' },
      { userId: 'adm1', role: 'ADMIN', isPrimaryManager: false, institutionId: 'inst-a' },
    ]) {
      const r1 = makeRes();
      await getCourseDetails({ params: { id: 'c1' }, user: badUser } as any, r1);
      expect(r1.statusCode).toBe(403);

      const r2 = makeRes();
      await getLessonDetails({ params: { id: 'l1' }, user: badUser } as any, r2);
      expect(r2.statusCode).toBe(403);
    }
  });

  it('HIGH-02: isSafeContentUrl & createLesson reject javascript:/data: URLs', async () => {
    expect(isSafeContentUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeContentUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeContentUrl('//evil.example/x.mp4')).toBe(false);
    expect(isSafeContentUrl('https://youtu.be/abc123456')).toBe(true);

    const res = makeRes();
    await createLesson({
      body: {
        title: 'Bad Lesson',
        courseId: '11111111-1111-4111-8111-111111111111',
        videoUrl: 'javascript:alert(1)',
      },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, res);
    expect(res.statusCode).toBe(400);
  });

  it('HIGH-03 & MED-01: offline exam rejects maxScore below existing grade, Decimal overflow, null scores, and null examDate', async () => {
    mockDb.offlineCenterExam.findFirst.mockResolvedValueOnce({ id: 'ex-1', institutionId: 'inst-a', maxScore: '50.00' });
    mockDb.offlineCenterExamGrade.findFirst.mockResolvedValueOnce({ obtainedScore: '47.50' });
    const resLower = makeRes();
    await updateOfflineExam({
      params: { examId: 'ex-1' },
      body: { maxScore: 40 },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resLower);
    expect(resLower.statusCode).toBe(400);
    expect(resLower.body.code).toBe('MAX_SCORE_BELOW_EXISTING_GRADE');

    const resOverflow = makeRes();
    await createOfflineExam({
      body: { name: 'Big Exam', examDate: '2026-12-16', maxScore: 10000 },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resOverflow);
    expect(resOverflow.statusCode).toBe(400);

    const resNullDate = makeRes();
    await createOfflineExam({
      body: { name: 'Null Date', examDate: null, maxScore: 50 },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resNullDate);
    expect(resNullDate.statusCode).toBe(400);

    mockDb.offlineCenterExam.findFirst.mockResolvedValueOnce({ id: 'ex-1', institutionId: 'inst-a', maxScore: '50.00' });
    const resNullScore = makeRes();
    await recordOfflineExamGrades({
      params: { examId: 'ex-1' },
      body: { grades: [{ studentId: 'stu-1', obtainedScore: null }] },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resNullScore);
    expect(resNullScore.statusCode).toBe(400);
  });

  it('HIGH-04: evaluateLessonAccessForStudent falls back to Assessment.passingScore, fails closed if absent, and excludes cheatingDetected attempts', async () => {
    mockDb.assessment.findUnique.mockResolvedValueOnce({ passingScore: 60 });
    mockDb.assessmentAttempt.findFirst.mockResolvedValueOnce(null);
    const res1 = await evaluateLessonAccessForStudent({
      id: 'l1', title: 'Locked', courseId: 'c1', isPublished: true,
      prerequisiteAssessmentId: 'asmt-1', prerequisitePassingScore: null,
      videoUrl: 'https://secret.test/x.mp4',
    }, 'stu-1');
    expect(res1.accessState).toBe('PREREQUISITE_LOCKED');
    expect(res1.sanitizedLesson.videoUrl).toBeNull();
    expect(mockDb.assessmentAttempt.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ cheatingDetected: false }),
      })
    );
  });

  it('HIGH-05: confirmTeacherCompletion & getStudentVideoAnalytics enforce institution isolation', async () => {
    mockDb.lesson.findFirst.mockResolvedValueOnce(null);
    mockDb.user.findFirst.mockResolvedValueOnce(null);
    const resComp = makeRes();
    await confirmTeacherCompletion({
      params: { id: 'foreign-lesson' },
      body: { studentId: 'foreign-stu' },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resComp);
    expect(resComp.statusCode).toBe(404);

    mockDb.user.findFirst.mockResolvedValueOnce(null);
    const resAna = makeRes();
    await getStudentVideoAnalytics({
      params: { studentId: 'foreign-stu' },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resAna);
    expect(resAna.statusCode).toBe(404);
  });

  it('MED-02 & MED-08: bulk homework rejects atomically when any item is invalid; deleteLesson soft-deletes instead of hard-delete', async () => {
    mockDb.user.findFirst.mockResolvedValueOnce({ id: 'stu-1', role: 'CENTER_STUDENT' });
    mockDb.lesson.findFirst.mockResolvedValueOnce({ id: 'l1', course: { teacherId: 't1' } });
    mockDb.centerHomeworkRecord.findUnique.mockResolvedValueOnce(null);

    const resBulk = makeRes();
    await recordCenterHomework({
      body: {
        records: [
          { studentId: 'stu-1', lessonId: 'l1', status: 'COMPLETED' },
          { studentId: 'stu-2', lessonId: 'l1', status: 'INVALID_STATUS' },
        ],
      },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resBulk);
    expect(resBulk.statusCode).toBe(400);
    expect(mockDb.$transaction).not.toHaveBeenCalled();

    mockDb.lesson.findUnique.mockResolvedValueOnce({
      id: 'l1', courseId: 'c1', course: { teacherId: 't1', institutionId: 'inst-a' },
    });
    mockDb.lesson.update.mockResolvedValueOnce({ id: 'l1', deletedAt: new Date() });
    const resDel = makeRes();
    await deleteLesson({
      params: { id: 'l1' },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resDel);
    expect(resDel.statusCode).toBe(200);
    expect(mockDb.lesson.delete).not.toHaveBeenCalled();
    expect(mockDb.lesson.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'l1' },
        data: expect.objectContaining({ isPublished: false }),
      })
    );
  });
});
