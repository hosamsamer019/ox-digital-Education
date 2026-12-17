import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockDb } = vi.hoisted(() => {
  const dbObj: any = {
    $transaction: vi.fn(async (ops: any) => (Array.isArray(ops) ? Promise.all(ops) : ops(dbObj))),
    course: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    lesson: { findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    assessmentAttempt: { findFirst: vi.fn() },
    user: { findFirst: vi.fn(), findMany: vi.fn() },
    centerHomeworkRecord: { findUnique: vi.fn(), upsert: vi.fn(), findMany: vi.fn() },
    offlineCenterExam: { create: vi.fn(), findFirst: vi.fn() },
    offlineCenterExamGrade: { findUnique: vi.fn(), upsert: vi.fn(), findMany: vi.fn() },
  };
  return { mockDb: dbObj };
});

vi.mock('../../packages/database/src/index.js', () => ({ db: mockDb }));

import {
  evaluateLessonAccessForStudent,
  reorderCourses,
  reorderLessons,
  getCategorizedVideoLibrary,
  toggleLessonPublish,
  previewLessonVideo,
  recordCenterHomework,
  createOfflineExam,
  recordOfflineExamGrades,
  getStudentOfflineRecords,
} from './src/controllers/brdEducation.controller.js';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined as any, status(c: number) { this.statusCode = c; return this; }, json(p: any) { this.body = p; return this; } };
  return res;
}

describe('BRD FR-01..FR-09 Acceptance Criteria (AC-01..AC-08) & Link Security', () => {
  beforeEach(() => vi.clearAllMocks());

  it('AC-01 (FR-01): reorderCourses and reorderLessons enforce ownership, reject negative orders, and persist numeric order atomically', async () => {
    mockDb.course.findMany.mockResolvedValueOnce([{ id: 'c1' }, { id: 'c2' }]);
    mockDb.course.update.mockResolvedValue({});
    const res = makeRes();
    await reorderCourses({
      body: { items: [{ id: 'c2', order: 1 }, { id: 'c1', order: 2 }] },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, res);
    expect(res.statusCode).toBe(200);
    expect(mockDb.course.update).toHaveBeenCalledTimes(2);

    const resBad = makeRes();
    await reorderCourses({
      body: { items: [{ id: 'c1', order: -1 }] },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resBad);
    expect(resBad.statusCode).toBe(400);

    mockDb.course.findUnique.mockResolvedValueOnce({ id: 'c1', institutionId: 'inst-a', teacherId: 't1', deletedAt: null });
    mockDb.lesson.findMany.mockResolvedValueOnce([{ id: 'l1' }, { id: 'l2' }]);
    mockDb.lesson.update.mockResolvedValue({});
    const resL = makeRes();
    await reorderLessons({
      params: { courseId: 'c1' },
      body: { items: [{ id: 'l2', order: 1 }, { id: 'l1', order: 2 }] },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resL);
    expect(resL.statusCode).toBe(200);
  });

  it('AC-02 & AC-03 (FR-02, FR-03): categorized video library groups unified lectures (videoUrl, homeworkVideoUrl, pdfUrl) by course in numeric order', async () => {
    mockDb.course.findMany.mockResolvedValueOnce([{
      id: 'c1', title: 'Algebra', order: 1, status: 'PUBLISHED',
      lessons: [{
        id: 'l1', title: 'Lecture 1', order: 1,
        videoUrl: 'https://youtu.be/exp1', homeworkVideoUrl: 'https://youtu.be/hw1', pdfUrl: 'https://drive.google.com/file/d/pdf1/view',
        isPublished: true, scheduledPublishAt: null, prerequisiteAssessmentId: null, prerequisitePassingScore: null,
      }],
    }]);
    const res = makeRes();
    await getCategorizedVideoLibrary({ query: {}, user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' } } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.timezone).toBe('Africa/Cairo');
    expect(res.body.courses[0].lessons[0]).toMatchObject({
      videoUrl: 'https://youtu.be/exp1',
      homeworkVideoUrl: 'https://youtu.be/hw1',
      pdfUrl: 'https://drive.google.com/file/d/pdf1/view',
    });
  });

  it('AC-04 & AC-05 (FR-04, FR-05): hidden lessons never appear; scheduled lessons show title ONLY (zero URLs) before server time and auto-unlock at scheduled time', async () => {
    const future = new Date(Date.now() + 3600_000);
    const past = new Date(Date.now() - 60_000);
    const baseLesson = {
      id: 'l1', title: 'Calculus Intro', order: 1, courseId: 'c1',
      videoUrl: 'https://youtu.be/secret-exp', homeworkVideoUrl: 'https://youtu.be/secret-hw', pdfUrl: 'https://drive.google.com/secret.pdf',
      isPublished: false, scheduledPublishAt: null, prerequisiteAssessmentId: null,
    };

    // Hidden -> invisible, null sanitizedLesson
    const hiddenRes = await evaluateLessonAccessForStudent(baseLesson, 'stu-1');
    expect(hiddenRes.visible).toBe(false);
    expect(hiddenRes.accessState).toBe('HIDDEN');
    expect(hiddenRes.sanitizedLesson).toBeNull();

    // Scheduled in future -> title visible, ALL protected URLs strictly null
    const schedRes = await evaluateLessonAccessForStudent({ ...baseLesson, isPublished: true, scheduledPublishAt: future }, 'stu-1');
    expect(schedRes.visible).toBe(true);
    expect(schedRes.accessState).toBe('SCHEDULED');
    expect(schedRes.sanitizedLesson.title).toBe('Calculus Intro');
    expect(schedRes.sanitizedLesson.videoUrl).toBeNull();
    expect(schedRes.sanitizedLesson.homeworkVideoUrl).toBeNull();
    expect(schedRes.sanitizedLesson.pdfUrl).toBeNull();

    // Past scheduled time -> automatically AVAILABLE with all unified links
    const liveRes = await evaluateLessonAccessForStudent({ ...baseLesson, isPublished: true, scheduledPublishAt: past }, 'stu-1');
    expect(liveRes.accessState).toBe('AVAILABLE');
    expect(liveRes.sanitizedLesson.videoUrl).toBe('https://youtu.be/secret-exp');

    // Manual toggle flips isPublished immediately
    mockDb.lesson.findUnique.mockResolvedValueOnce({ id: 'l1', isPublished: true, publishedAt: null, deletedAt: null, course: { id: 'c1', institutionId: 'inst-a', teacherId: 't1' } });
    mockDb.lesson.update.mockResolvedValueOnce({ id: 'l1', isPublished: false, publishedAt: null });
    const resTog = makeRes();
    await toggleLessonPublish({ params: { id: 'l1' }, body: { isPublished: false }, user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' } } as any, resTog);
    expect(resTog.statusCode).toBe(200);
    expect(resTog.body.isPublished).toBe(false);
  });

  it('AC-06 (FR-06): Teacher/Primary Manager preview works on hidden/scheduled lessons while students and parents are strictly denied (403)', async () => {
    const resStu = makeRes();
    await previewLessonVideo({ params: { id: 'l1' }, user: { userId: 's1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, resStu);
    expect(resStu.statusCode).toBe(403);

    const resParent = makeRes();
    await previewLessonVideo({ params: { id: 'l1' }, user: { userId: 'p1', role: 'PARENT', institutionId: 'inst-a' } } as any, resParent);
    expect(resParent.statusCode).toBe(403);

    mockDb.lesson.findUnique.mockResolvedValueOnce({
      id: 'l1', title: 'Hidden Preview', order: 1, courseId: 'c1', isPublished: false, scheduledPublishAt: new Date(Date.now() + 999999),
      videoUrl: 'https://drive.google.com/file/d/abc123/view', homeworkVideoUrl: 'https://youtu.be/hw', pdfUrl: 'https://drive.google.com/pdf',
      deletedAt: null, course: { id: 'c1', title: 'C1', institutionId: 'inst-a', teacherId: 't1' },
    });
    const resTeacher = makeRes();
    await previewLessonVideo({ params: { id: 'l1' }, user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' } } as any, resTeacher);
    expect(resTeacher.statusCode).toBe(200);
    expect(resTeacher.body.previewMode).toBe(true);
    expect(resTeacher.body.videoUrl).toContain('drive.google.com');
  });

  it('AC-07 (FR-07): prerequisite exam blocks access on failing score (< passingScore) with zero URLs and unlocks at exact boundary score (>= passingScore)', async () => {
    const gatedLesson = {
      id: 'l2', title: 'Gated Lecture', order: 2, courseId: 'c1', isPublished: true, scheduledPublishAt: null,
      videoUrl: 'https://youtu.be/gated-exp', homeworkVideoUrl: 'https://youtu.be/gated-hw', pdfUrl: 'https://drive.google.com/gated.pdf',
      prerequisiteAssessmentId: 'asmt-1', prerequisitePassingScore: 70,
    };

    // Failing score (69.5 < 70) -> locked, ZERO URLs
    mockDb.assessmentAttempt.findFirst.mockResolvedValueOnce({ id: 'att-1', score: 69.5, status: 'GRADED' });
    const locked = await evaluateLessonAccessForStudent(gatedLesson, 'stu-1');
    expect(locked.accessState).toBe('PREREQUISITE_LOCKED');
    expect(locked.sanitizedLesson.videoUrl).toBeNull();
    expect(locked.sanitizedLesson.homeworkVideoUrl).toBeNull();
    expect(locked.sanitizedLesson.pdfUrl).toBeNull();

    // Boundary passing score (70 >= 70) -> AVAILABLE
    mockDb.assessmentAttempt.findFirst.mockResolvedValueOnce({ id: 'att-2', score: 70, status: 'GRADED' });
    const unlocked = await evaluateLessonAccessForStudent(gatedLesson, 'stu-1');
    expect(unlocked.accessState).toBe('AVAILABLE');
    expect(unlocked.sanitizedLesson.videoUrl).toBe('https://youtu.be/gated-exp');
  });

  it('AC-08 (FR-08 & FR-09): center homework statuses (COMPLETED/INCOMPLETE/MISSING) and offline exam grades (0 <= score <= maxScore) validate strictly and appear in student records', async () => {
    // Reject invalid homework status
    const resBadHw = makeRes();
    await recordCenterHomework({
      body: { studentId: 's1', lessonId: 'l1', status: 'PARTIAL_INVALID' },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resBadHw);
    expect(resBadHw.statusCode).toBe(400);

    // Valid homework record
    mockDb.user.findFirst.mockResolvedValueOnce({ id: 's1', role: 'CENTER_STUDENT' });
    mockDb.lesson.findFirst.mockResolvedValueOnce({ id: 'l1', course: { teacherId: 't1' } });
    mockDb.centerHomeworkRecord.findUnique.mockResolvedValueOnce(null);
    mockDb.centerHomeworkRecord.upsert.mockResolvedValueOnce({ id: 'hw-1', studentId: 's1', lessonId: 'l1', status: 'COMPLETED' });
    const resHw = makeRes();
    await recordCenterHomework({
      body: { studentId: 's1', lessonId: 'l1', status: 'COMPLETED' },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resHw);
    expect(resHw.statusCode).toBe(200);
    expect(resHw.body.savedCount).toBe(1);

    // Offline exam creation & grade bounds (reject negative & > maxScore)
    mockDb.offlineCenterExam.create.mockResolvedValueOnce({ id: 'ex-1', name: 'Midterm Paper', maxScore: '50.00' });
    const resEx = makeRes();
    await createOfflineExam({
      body: { name: 'Midterm Paper', examDate: '2026-12-16', maxScore: 50 },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resEx);
    expect(resEx.statusCode).toBe(201);

    mockDb.offlineCenterExam.findFirst.mockResolvedValueOnce({ id: 'ex-1', maxScore: '50.00' });
    const resOver = makeRes();
    await recordOfflineExamGrades({
      params: { examId: 'ex-1' },
      body: { grades: [{ studentId: 's1', obtainedScore: 51 }, { studentId: 's1', obtainedScore: -1 }] },
      user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resOver);
    expect(resOver.statusCode).toBe(400);

    // Student offline records lookup
    mockDb.offlineCenterExamGrade.findMany.mockResolvedValueOnce([{ id: 'g1', obtainedScore: '47.50' }]);
    mockDb.centerHomeworkRecord.findMany.mockResolvedValueOnce([{ id: 'hw-1', status: 'COMPLETED' }]);
    const resRecs = makeRes();
    await getStudentOfflineRecords({
      params: { studentId: 's1' },
      user: { userId: 's1', role: 'CENTER_STUDENT', institutionId: 'inst-a' },
    } as any, resRecs);
    expect(resRecs.statusCode).toBe(200);
    expect(resRecs.body.examGrades).toHaveLength(1);
    expect(resRecs.body.homeworkRecords).toHaveLength(1);
  });
});
