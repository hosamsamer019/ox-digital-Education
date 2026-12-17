import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    user: {
      count: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      groupBy: vi.fn(),
    },
    course: { count: vi.fn(), findMany: vi.fn() },
    lesson: { count: vi.fn() },
    exam: { count: vi.fn() },
    homework: { count: vi.fn() },
    courseEnrollment: { count: vi.fn() },
    submission: { count: vi.fn() },
    examAttempt: { findMany: vi.fn() },
    payment: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
    chatMessage: { count: vi.fn() },
    chatSession: { count: vi.fn(), findMany: vi.fn() },
  },
}));

vi.mock('../../../packages/database/src/index.js', () => ({ db: mockDb }));
vi.mock('../src/services/academicAssessment.service.js', () => ({
  getStudentAcademicAssessment: vi.fn().mockResolvedValue({ status: 'INSUFFICIENT_DATA', average: null }),
  calculateAcademicAssessment: vi.fn().mockReturnValue({ status: 'INSUFFICIENT_DATA', average: null, eligibleAssessmentCount: 0, minimumRequired: 3 }),
}));

import {
  getAdminAnalytics,
  getParentAnalytics,
  getStudentReport,
  getRiskAnalytics,
  getAIStats,
  getAcademicAssessmentController,
} from '../src/controllers/analytics.controller.js';
import { verifyToken } from '../src/middlewares/auth.middleware.js';
import { stripeWebhook } from '../src/controllers/stripe.webhook.js';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined };
  res.status = vi.fn((code: number) => { res.statusCode = code; return res; });
  res.json = vi.fn((payload: any) => { res.body = payload; return res; });
  return res;
}

describe('SEC-01 / SEC-03 / SEC-04: Analytics Service Security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = 'test-analytics-jwt-secret-123456';
  });

  it('SEC-01: getAdminAnalytics denies non-primary admin and missing institutionId (fail-closed)', async () => {
    const res1 = makeRes();
    await getAdminAnalytics({ user: { userId: 'u1', role: 'ADMIN', isPrimaryManager: false, institutionId: 'inst-1' } } as any, res1);
    expect(res1.statusCode).toBe(403);

    const res2 = makeRes();
    await getAdminAnalytics({ user: { userId: 'u1', role: 'ADMIN', isPrimaryManager: true, institutionId: null } } as any, res2);
    expect(res2.statusCode).toBe(403);
  });

  it('SEC-01: getAdminAnalytics scopes all queries to authoritative institutionId', async () => {
    mockDb.user.count.mockResolvedValue(2);
    mockDb.course.count.mockResolvedValue(1);
    mockDb.lesson.count.mockResolvedValue(1);
    mockDb.exam.count.mockResolvedValue(1);
    mockDb.homework.count.mockResolvedValue(1);
    mockDb.courseEnrollment.count.mockResolvedValue(1);
    mockDb.submission.count.mockResolvedValue(0);
    mockDb.examAttempt.findMany.mockResolvedValue([]);
    mockDb.payment.findMany.mockResolvedValue([]);
    mockDb.user.groupBy.mockResolvedValue([]);
    mockDb.course.findMany.mockResolvedValue([]);

    const res = makeRes();
    await getAdminAnalytics(
      { user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' }, tenantContext: { institutionId: 'inst-A' } } as any,
      res
    );

    expect(res.statusCode).toBe(200);
    expect(mockDb.user.count).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ institutionId: 'inst-A' }) }));
    expect(mockDb.course.count).toHaveBeenCalledWith({ where: { institutionId: 'inst-A' } });
    expect(mockDb.payment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        status: 'COMPLETED',
        OR: [
          { institutionId: 'inst-A' },
          { institutionId: null, user: { institutionId: 'inst-A' } },
        ],
      },
    }));
  });

  it('SEC-01: getStudentReport enforces cross-tenant denial and excludes password hash via explicit select', async () => {
    // Cross-tenant student not found in inst-A
    mockDb.user.findFirst.mockResolvedValueOnce(null);
    const resDenied = makeRes();
    await getStudentReport(
      { params: { studentId: 'stu-inst-B' }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any,
      resDenied
    );
    expect(resDenied.statusCode).toBe(404);

    // Same-institution student uses explicit select without password
    mockDb.user.findFirst.mockResolvedValueOnce({ id: 'stu-A', name: 'Student A', email: 'a@test.invalid', institutionId: 'inst-A' });
    const resOk = makeRes();
    await getStudentReport(
      { params: { studentId: 'stu-A' }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any,
      resOk
    );
    expect(resOk.statusCode).toBe(200);
    expect(resOk.body.password).toBeUndefined();
    const callArg = mockDb.user.findFirst.mock.calls[1][0];
    expect(callArg.select).toBeDefined();
    expect(callArg.select.password).toBeUndefined();
    // Phase 1.5 SEC-01: Nested exam & homework projections must exclude unsanitized questions/answer keys
    expect(callArg.select.examAttempts.include.exam.select.questions).toBeUndefined();
    expect(callArg.select.submissions.include.homework.select.questions).toBeUndefined();
  });

  it('SEC-10: analytics-service verifyToken rejects sessions revoked via Redis user revocation', async () => {
    const { revokeAllUserSessions } = await import('@shared/utils');
    const oldToken = jwt.sign({ userId: 'u-revoked-analytics', role: 'ADMIN', iat: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET!);
    await revokeAllUserSessions('u-revoked-analytics');
    const res = makeRes();
    const next = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${oldToken}` } } as any, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe('SESSION_REVOKED');
    expect(next).not.toHaveBeenCalled();
  });

  it('SEC-01: getParentAnalytics uses explicit select (no password) and scopes to institutionId', async () => {
    mockDb.user.findMany.mockResolvedValueOnce([{ id: 'child-1', name: 'Child', institutionId: 'inst-A' }]);
    const res = makeRes();
    await getParentAnalytics(
      { user: { userId: 'parent-1', role: 'PARENT', institutionId: 'inst-A' } } as any,
      res
    );
    expect(res.statusCode).toBe(200);
    const callArg = mockDb.user.findMany.mock.calls[0][0];
    expect(callArg.where).toMatchObject({ parentId: 'parent-1', institutionId: 'inst-A', deletedAt: null });
    expect(callArg.select).toBeDefined();
    expect(callArg.select.password).toBeUndefined();
  });

  it('SEC-01: getAIStats & getRiskAnalytics & getAcademicAssessmentController enforce institutionId', async () => {
    mockDb.chatMessage.count.mockResolvedValue(0);
    mockDb.chatSession.count.mockResolvedValue(0);
    mockDb.chatSession.findMany.mockResolvedValue([]);
    const resAi = makeRes();
    await getAIStats({ user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resAi);
    expect(resAi.statusCode).toBe(200);
    expect(mockDb.chatSession.count).toHaveBeenCalledWith({ where: { user: { institutionId: 'inst-A', deletedAt: null } } });

    mockDb.user.findMany.mockResolvedValue([]);
    const resRisk = makeRes();
    await getRiskAnalytics({ user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resRisk);
    expect(resRisk.statusCode).toBe(200);
    expect(mockDb.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ institutionId: 'inst-A' }) }));

    mockDb.user.findFirst.mockResolvedValueOnce(null);
    const resAcad = makeRes();
    await getAcademicAssessmentController(
      { params: { studentId: 'stu-B' }, query: {}, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any,
      resAcad
    );
    expect(resAcad.statusCode).toBe(404);
  });

  it('SEC-04: verifyToken rejects video-stream purpose tokens on analytics APIs', async () => {
    const videoToken = jwt.sign({ userId: 'u1', lessonId: 'l1', purpose: 'video-stream', type: 'video-ticket' }, process.env.JWT_SECRET!);
    const res = makeRes();
    const next = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${videoToken}` } } as any, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('SEC-03: stripeWebhook fails closed (503) when secrets missing and rejects non-Buffer raw body (400)', async () => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    const res503 = makeRes();
    await stripeWebhook({ headers: {}, body: Buffer.from('{}') } as any, res503);
    expect(res503.statusCode).toBe(503);

    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_dummy';
    const res400 = makeRes();
    await stripeWebhook({ headers: { 'stripe-signature': 't=1,v1=bad' }, body: { parsed: true } } as any, res400);
    expect(res400.statusCode).toBe(400);
  });
});
