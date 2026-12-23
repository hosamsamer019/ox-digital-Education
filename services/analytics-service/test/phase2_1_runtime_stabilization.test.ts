import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockUserCount = vi.fn();
const mockUserGroupBy = vi.fn();
const mockUserFindFirst = vi.fn();
const mockUserFindMany = vi.fn();
const mockCourseCount = vi.fn();
const mockCourseFindMany = vi.fn();
const mockLessonCount = vi.fn();
const mockExamCount = vi.fn();
const mockHomeworkCount = vi.fn();
const mockEnrollmentCount = vi.fn();
const mockSubmissionCount = vi.fn();
const mockExamAttemptFindMany = vi.fn();
const mockPaymentFindMany = vi.fn();

vi.mock('../../../packages/database/src/index.js', () => ({
  db: {
    user: {
      count: (...args: any[]) => mockUserCount(...args),
      groupBy: (...args: any[]) => mockUserGroupBy(...args),
      findFirst: (...args: any[]) => mockUserFindFirst(...args),
      findMany: (...args: any[]) => mockUserFindMany(...args),
    },
    course: {
      count: (...args: any[]) => mockCourseCount(...args),
      findMany: (...args: any[]) => mockCourseFindMany(...args),
    },
    lesson: { count: (...args: any[]) => mockLessonCount(...args) },
    exam: { count: (...args: any[]) => mockExamCount(...args) },
    homework: { count: (...args: any[]) => mockHomeworkCount(...args) },
    courseEnrollment: { count: (...args: any[]) => mockEnrollmentCount(...args) },
    submission: { count: (...args: any[]) => mockSubmissionCount(...args) },
    examAttempt: { findMany: (...args: any[]) => mockExamAttemptFindMany(...args) },
    payment: { findMany: (...args: any[]) => mockPaymentFindMany(...args) },
  },
}));

vi.mock('../src/services/academicAssessment.service.js', () => ({
  getStudentAcademicAssessment: vi.fn().mockResolvedValue({ status: 'INSUFFICIENT_DATA', average: null }),
  calculateAcademicAssessment: vi.fn().mockReturnValue({ status: 'INSUFFICIENT_DATA', average: null, eligibleAssessmentCount: 0, minimumRequired: 3 }),
}));

import {
  getAdminAnalytics,
  getTeacherAnalytics,
  getRiskAnalytics,
} from '../src/controllers/analytics.controller.js';

function makeRes() {
  return {
    statusCode: 200,
    body: null as any,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
}

describe('Phase 2.1 — Analytics Service Runtime Stabilization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserCount.mockResolvedValue(5);
    mockUserGroupBy.mockResolvedValue([{ role: 'ONLINE_STUDENT', _count: 3 }]);
    mockCourseCount.mockResolvedValue(1);
    mockLessonCount.mockResolvedValue(2);
    mockExamCount.mockResolvedValue(1);
    mockHomeworkCount.mockResolvedValue(1);
    mockEnrollmentCount.mockResolvedValue(2);
    mockSubmissionCount.mockResolvedValue(1);
    mockExamAttemptFindMany.mockResolvedValue([]);
    mockPaymentFindMany.mockResolvedValue([]);
    mockCourseFindMany.mockResolvedValue([{ id: 'c-1', title: 'Algebra', exams: [{ attempts: [{ score: 80 }] }], enrollments: [{ studentId: 's-1' }] }]);
    mockUserFindFirst.mockResolvedValue({ id: 't-1' });
    mockUserFindMany.mockResolvedValue([]);
  });

  it('DEF-01: getAdminAnalytics uses explicit select on db.course.findMany (avoids Course.order P2022) and returns 200', async () => {
    const req: any = {
      user: { userId: 'mgr-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
      tenantContext: { institutionId: 'inst-1' },
    };
    const res = makeRes();

    await getAdminAnalytics(req, res as any);

    expect(res.statusCode).toBe(200);
    expect(res.body?.overview?.totalUsers).toBe(5);
    expect(res.body?.performanceData).toEqual([{ course: 'Algebra', average: 80 }]);
    const courseQuery = mockCourseFindMany.mock.calls[0][0];
    expect(courseQuery.select).toBeDefined();
    expect(courseQuery.include).toBeUndefined();
    expect(courseQuery.select.order).toBeUndefined();
  });

  it('DEF-02: getTeacherAnalytics uses explicit select on db.course.findMany and returns 200', async () => {
    const req: any = {
      params: { id: 't-1' },
      user: { userId: 't-1', role: 'TEACHER', institutionId: 'inst-1' },
      tenantContext: { institutionId: 'inst-1' },
    };
    const res = makeRes();

    await getTeacherAnalytics(req, res as any);

    expect(res.statusCode).toBe(200);
    const courseQuery = mockCourseFindMany.mock.calls[0][0];
    expect(courseQuery.select).toBeDefined();
    expect(courseQuery.include).toBeUndefined();
    expect(courseQuery.select.order).toBeUndefined();
  });

  it('DEF-03: getRiskAnalytics uses explicit select on enrollments.course and returns 200', async () => {
    const req: any = {
      user: { userId: 'mgr-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
      tenantContext: { institutionId: 'inst-1' },
    };
    const res = makeRes();

    await getRiskAnalytics(req, res as any);

    expect(res.statusCode).toBe(200);
    const userQuery = mockUserFindMany.mock.calls[0][0];
    expect(userQuery.select.enrollments.select).toBeDefined();
    expect(userQuery.select.enrollments.include).toBeUndefined();
    expect(userQuery.select.enrollments.select.course.select).toEqual({ id: true, title: true });
  });
});
