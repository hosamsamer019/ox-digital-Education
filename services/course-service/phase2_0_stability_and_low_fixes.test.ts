import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';

const { mockDb, mockEnrollment } = vi.hoisted(() => ({
  mockDb: {
    lesson: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn() },
    lessonQuiz: { findMany: vi.fn(), deleteMany: vi.fn(), update: vi.fn(), create: vi.fn() },
    course: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn() },
    user: { findUnique: vi.fn() },
  } as any,
  mockEnrollment: vi.fn(async () => true),
}));

vi.mock('../../packages/database/src/index.js', () => ({ db: mockDb }));
vi.mock('./src/utils/enrollment.js', () => ({ checkUserEnrollment: mockEnrollment }));

import { updateLesson, getLessons, getCourses, getCourseDetails } from './src/controllers/course.controller.js';

function makeRes() {
  return {
    statusCode: 200,
    body: undefined as any,
    status(c: number) { this.statusCode = c; return this; },
    json(p: any) { this.body = p; return this; },
  };
}

describe('Phase 2.0 — Backend NF-02, LOW-04, LOW-05, LOW-06 Regression Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnrollment.mockResolvedValue(true);
  });

  it('NF-02: course.routes.ts mounts GET /uploads BEFORE GET /:id catch-all', () => {
    const routesSrc = fs.readFileSync(path.resolve(__dirname, 'src/routes/course.routes.ts'), 'utf8');
    const uploadsIdx = routesSrc.indexOf("router.get('/uploads'");
    const catchAllIdx = routesSrc.indexOf("router.get('/:id'");
    expect(uploadsIdx).toBeGreaterThan(-1);
    expect(catchAllIdx).toBeGreaterThan(-1);
    expect(uploadsIdx).toBeLessThan(catchAllIdx);
  });

  it('LOW-04: updateLesson rejects foreign quiz ID with 403 BEFORE executing db.lesson.update (zero partial persistence)', async () => {
    mockDb.lesson.findUnique.mockResolvedValueOnce({
      id: 'lesson-1',
      courseId: 'course-1',
      videoUrl: null,
      course: { teacherId: 't1', institutionId: 'inst-a' },
    });
    mockDb.lessonQuiz.findMany.mockResolvedValueOnce([{ id: '11111111-1111-4111-8111-111111111111' }]);

    const res = makeRes();
    await updateLesson(
      {
        params: { id: 'lesson-1' },
        body: {
          title: 'Should Not Persist',
          quizzes: [
            {
              id: '22222222-2222-4222-8222-222222222222',
              timestampSec: 10,
              question: 'Foreign quiz',
              options: ['A', 'B'],
              correctAnswer: 'A',
            },
          ],
        },
        user: { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
      } as any,
      res as any
    );

    expect(res.statusCode).toBe(403);
    expect(mockDb.lesson.update).not.toHaveBeenCalled();
  });

  it('LOW-05: getLessons filters course.deletedAt: null for TEACHER, STUDENT, and PRIMARY_MANAGER', async () => {
    mockDb.lesson.findMany.mockResolvedValue([]);
    mockDb.lesson.count.mockResolvedValue(0);

    for (const user of [
      { userId: 't1', role: 'TEACHER', institutionId: 'inst-a' },
      { userId: 's1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' },
      { userId: 'pm1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-a' },
    ]) {
      mockDb.lesson.findMany.mockClear();
      const res = makeRes();
      await getLessons({ query: {}, user } as any, res as any);
      expect(res.statusCode).toBe(200);
      const whereArg = mockDb.lesson.findMany.mock.calls[0][0].where;
      expect(whereArg.course.deletedAt).toBeNull();
    }
  });

  it('LOW-06: getCourseDetails aligns _count.lessons with post-filter totalLessons (excludes hidden lessons)', async () => {
    mockDb.course.findUnique.mockResolvedValueOnce({
      id: 'c1',
      title: 'Math',
      institutionId: 'inst-a',
      teacherId: 't1',
      _count: { lessons: 2, enrollments: 1, exams: 0, homeworks: 0 },
      lessons: [
        { id: 'l-pub', title: 'Public', isPublished: true, deletedAt: null, videoUrl: 'https://youtu.be/abc12345', quizzes: [], progress: [] },
        { id: 'l-hid', title: 'Hidden', isPublished: false, deletedAt: null, videoUrl: 'https://youtu.be/secret123', quizzes: [], progress: [] },
      ],
    });
    mockDb.user.findUnique.mockResolvedValueOnce({ id: 'stu-1' });

    const res = makeRes();
    await getCourseDetails(
      { params: { id: 'c1' }, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any,
      res as any
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.totalLessons).toBe(1);
    expect(res.body._count.lessons).toBe(1);
    expect(res.body.lessons.map((l: any) => l.id)).toEqual(['l-pub']);
  });

  it('LOW-06 (Phase 2.0.2): getCourses aligns _count.lessons with post-filter totalLessons & lessonsCount consistently with getCourseDetails', async () => {
    mockDb.course.findMany.mockResolvedValueOnce([
      {
        id: 'c1',
        title: 'Math',
        institutionId: 'inst-a',
        teacherId: 't1',
        _count: { lessons: 3, enrollments: 1, exams: 0, homeworks: 0 },
        lessons: [
          { id: 'l-pub', title: 'Public', isPublished: true, deletedAt: null, videoUrl: 'https://youtu.be/abc12345', progress: [] },
          { id: 'l-hid', title: 'Hidden', isPublished: false, deletedAt: null, videoUrl: 'https://youtu.be/secret123', progress: [] },
          { id: 'l-del', title: 'Deleted', isPublished: true, deletedAt: new Date(), videoUrl: 'https://youtu.be/del123', progress: [] },
        ],
      },
    ]);
    mockDb.course.count.mockResolvedValueOnce(1);

    const resList = makeRes();
    await getCourses(
      { query: {}, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any,
      resList as any
    );

    expect(resList.statusCode).toBe(200);
    const courseItem = resList.body.data[0];
    expect(courseItem.totalLessons).toBe(1);
    expect(courseItem.lessonsCount).toBe(1);
    expect(courseItem._count.lessons).toBe(1);
    expect(courseItem.lessons.map((l: any) => l.id)).toEqual(['l-pub']);
  });
});
