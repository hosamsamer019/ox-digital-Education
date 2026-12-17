import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const { mockDb, mockCheckEnrollment, mockEmit, mockAuthState, mockIsRevoked } = vi.hoisted(() => ({
  mockDb: {
    temporaryAsset: { findFirst: vi.fn() },
    course: { findUnique: vi.fn(), findFirst: vi.fn() },
    exam: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    assessment: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    homework: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    submission: { create: vi.fn(), findFirst: vi.fn() },
    user: { findUnique: vi.fn() },
    notification: { create: vi.fn() },
    payment: { findFirst: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
    courseEnrollment: { upsert: vi.fn() },
    $transaction: vi.fn(),
  },
  mockCheckEnrollment: vi.fn(),
  mockEmit: vi.fn(),
  mockAuthState: vi.fn(),
  mockIsRevoked: vi.fn(),
}));

vi.mock('../../packages/database/src/index.js', () => ({ db: mockDb }));
vi.mock('@smartmath/database', () => ({ verifyAuthoritativeAccountState: mockAuthState }));
vi.mock('@shared/utils', async (importOriginal) => {
  const actual: any = await importOriginal();
  return { ...actual, isSessionRevokedForUser: mockIsRevoked };
});
vi.mock('./src/utils/enrollment.js', () => ({ checkUserEnrollment: mockCheckEnrollment }));
vi.mock('./src/utils/notification.helper.js', () => ({
  notifyCourseStudents: vi.fn().mockResolvedValue(undefined),
  notifyTeacher: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('./src/socket.js', () => ({ io: { to: vi.fn(() => ({ emit: mockEmit })) } }));

import { serveAuthorizedAssessmentAsset } from './src/controllers/privateAsset.controller.js';
import { createExam, updateExam } from './src/controllers/exam.controller.js';
import { createHomework, updateHomework, submitHomework } from './src/controllers/homework.controller.js';
import { handleWebhook } from './src/controllers/payment.controller.js';
import { generateVideoTicket } from './src/services/videoToken.service.js';
import { verifyToken } from './src/middlewares/auth.middleware.js';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined, headers: {}, sentFile: null };
  res.status = vi.fn((code: number) => { res.statusCode = code; return res; });
  res.json = vi.fn((payload: any) => { res.body = payload; return res; });
  res.setHeader = vi.fn((k: string, v: string) => { res.headers[k] = v; });
  res.sendFile = vi.fn((p: string) => { res.sentFile = p; return res; });
  return res;
}

function buildPaymobHmac(obj: any, secret: string): string {
  const hmacFields = [
    'amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction',
    'id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded',
    'is_standalone_payment', 'is_voided', 'order', 'owner', 'pending',
    'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success',
  ];
  const concat = hmacFields.map(f => {
    let v: any = obj;
    for (const k of f.split('.')) v = v?.[k];
    if (f === 'order' && v && typeof v === 'object') v = v.id;
    return String(v ?? '');
  }).join('');
  return crypto.createHmac('sha512', secret).update(concat).digest('hex');
}

describe('Phase 1.6 Security Closure — Findings A, C, D, E (Course Service)', () => {
  const testUuid = '11111111-2222-4333-8444-555555555555';
  const fixtureFilename = `${testUuid}.png`;
  const fixtureDir = path.resolve(process.cwd(), 'uploads', 'assessment-assets');
  const fixturePath = path.join(fixtureDir, fixtureFilename);

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = 'phase16-jwt-secret-1234567890abcdef';
    process.env.VIDEO_TOKEN_SECRET = 'phase16-video-secret-fedcba0987654321';
    process.env.PAYMOB_HMAC_SECRET = 'phase16-paymob-hmac-secret';
    process.env.NODE_ENV = 'test';
    mockIsRevoked.mockResolvedValue(false);
    if (!fs.existsSync(fixtureDir)) fs.mkdirSync(fixtureDir, { recursive: true });
    fs.writeFileSync(fixturePath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]));
  });

  afterEach(() => {
    if (fs.existsSync(fixturePath)) fs.unlinkSync(fixturePath);
  });

  // ── FINDING A (SEC-05): Private Assessment Asset Authorization ──────────────
  describe('Finding A (SEC-05): Private Assessment Asset Cross-Institution Authorization', () => {
    const assetInstA = {
      id: 'ta-1',
      storageKey: `assessment-assets/${fixtureFilename}`,
      assessment: { id: 'assess-A', teacherId: 't-A', courseId: 'c-A', course: { id: 'c-A', institutionId: 'inst-A', teacherId: 't-A' } },
    };

    it('allows Institution A Primary Manager and enrolled student to retrieve own asset with safe headers', async () => {
      mockDb.temporaryAsset.findFirst.mockResolvedValueOnce(assetInstA);
      const resPm = makeRes();
      await serveAuthorizedAssessmentAsset(
        { params: { filename: fixtureFilename }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any,
        resPm
      );
      expect(resPm.sentFile).toBe(fixturePath);
      expect(resPm.headers['X-Content-Type-Options']).toBe('nosniff');
      expect(resPm.headers['Content-Security-Policy']).toContain('sandbox');
      expect(resPm.headers['Cache-Control']).toBe('private, no-store');

      mockDb.temporaryAsset.findFirst.mockResolvedValueOnce(assetInstA);
      mockCheckEnrollment.mockResolvedValueOnce(true);
      const resStu = makeRes();
      await serveAuthorizedAssessmentAsset(
        { params: { filename: fixtureFilename }, user: { userId: 'stu-A', role: 'ONLINE_STUDENT', institutionId: 'inst-A' } } as any,
        resStu
      );
      expect(resStu.sentFile).toBe(fixturePath);
    });

    it('denies cross-institution (Inst B -> Inst A), unenrolled student, missing tenant, unauth, and path traversal', async () => {
      // Cross-institution PM (Inst B requesting Inst A asset) -> uniform 404
      mockDb.temporaryAsset.findFirst.mockResolvedValueOnce(assetInstA);
      const resCross = makeRes();
      await serveAuthorizedAssessmentAsset(
        { params: { filename: fixtureFilename }, user: { userId: 'pm-B', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-B' } } as any,
        resCross
      );
      expect(resCross.statusCode).toBe(404);
      expect(resCross.sentFile).toBeNull();

      // Unenrolled student -> 404
      mockDb.temporaryAsset.findFirst.mockResolvedValueOnce(assetInstA);
      mockCheckEnrollment.mockResolvedValueOnce(false);
      const resUnenrolled = makeRes();
      await serveAuthorizedAssessmentAsset(
        { params: { filename: fixtureFilename }, user: { userId: 'stu-other', role: 'ONLINE_STUDENT', institutionId: 'inst-A' } } as any,
        resUnenrolled
      );
      expect(resUnenrolled.statusCode).toBe(404);

      // Missing institutionId -> 403
      const resNoInst = makeRes();
      await serveAuthorizedAssessmentAsset(
        { params: { filename: fixtureFilename }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: null } } as any,
        resNoInst
      );
      expect(resNoInst.statusCode).toBe(403);

      // Unauthenticated -> 401
      const resUnauth = makeRes();
      await serveAuthorizedAssessmentAsset({ params: { filename: fixtureFilename }, user: undefined } as any, resUnauth);
      expect(resUnauth.statusCode).toBe(401);

      // Path traversal & HTML/SVG filename -> 400
      for (const bad of ['../secret.png', 'evil.html', 'xss.svg', `${testUuid}.php.png`]) {
        const resBad = makeRes();
        await serveAuthorizedAssessmentAsset(
          { params: { filename: bad }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any,
          resBad
        );
        expect(resBad.statusCode).toBe(400);
      }
    });
  });

  // ── FINDING C (SEC-03): Paymob Signature, Amount & Replay Integrity ───────
  describe('Finding C (SEC-03): Paymob Signature, Minor-Unit Amount, Currency & Replay Integrity', () => {
    const baseObj = {
      amount_cents: 10000, created_at: '2026-12-15', currency: 'EGP', error_occured: false,
      has_parent_transaction: false, id: 1, integration_id: 2, is_3d_secure: true, is_auth: false,
      is_capture: false, is_refunded: false, is_standalone_payment: true, is_voided: false,
      order: { id: 'ord-99' }, owner: 3, pending: false,
      source_data: { pan: '1234', sub_type: 'Visa', type: 'card' }, success: true,
    };

    it('rejects unknown provider, missing/wrong/malformed sig, and missing order ID', async () => {
      const resUnknown = makeRes();
      await handleWebhook({ params: { provider: 'unknown_gw' }, body: {}, query: {}, headers: {} } as any, resUnknown);
      expect(resUnknown.statusCode).toBe(400);

      for (const badHmac of [undefined, '', 'not-valid-hmac']) {
        const resBadSig = makeRes();
        await handleWebhook({ params: { provider: 'paymob' }, body: { obj: baseObj, hmac: badHmac }, query: {}, headers: {} } as any, resBadSig);
        expect(resBadSig.statusCode).toBe(400);
      }

      const noOrderObj = { ...baseObj, order: {} };
      const sigNoOrder = buildPaymobHmac(noOrderObj, process.env.PAYMOB_HMAC_SECRET!);
      const resNoOrder = makeRes();
      await handleWebhook({ params: { provider: 'paymob' }, body: { obj: noOrderObj, hmac: sigNoOrder }, query: {}, headers: {} } as any, resNoOrder);
      expect(resNoOrder.statusCode).toBe(400);
    });

    it('rejects NaN, Infinity, negative, zero, underpayment, and currency mismatch (marks PENDING FAILED, never enrolls)', async () => {
      const badCases = [
        { ...baseObj, amount_cents: NaN },
        { ...baseObj, amount_cents: Infinity },
        { ...baseObj, amount_cents: -5000 },
        { ...baseObj, amount_cents: 0 },
        { ...baseObj, amount_cents: 9999 }, // 99.99 vs 100.00 underpayment
        { ...baseObj, currency: 'USD' },
      ];
      for (const obj of badCases) {
        vi.clearAllMocks();
        const sig = buildPaymobHmac(obj, process.env.PAYMOB_HMAC_SECRET!);
        const updateMany = vi.fn().mockResolvedValue({ count: 1 });
        mockDb.$transaction.mockImplementationOnce(async (fn: any) => fn({
          payment: { findFirst: vi.fn().mockResolvedValue({ id: 'p-1', amount: 100, currency: 'EGP', status: 'PENDING', userId: 'u1', courseId: 'c1' }), updateMany },
          courseEnrollment: { upsert: mockDb.courseEnrollment.upsert },
        }));
        const res = makeRes();
        await handleWebhook({ params: { provider: 'paymob' }, body: { obj, hmac: sig }, query: {}, headers: {} } as any, res);
        expect(res.statusCode).toBe(200);
        // Provider-level rejection (NaN/Infinity/<=0) marks PENDING -> FAILED by providerOrderId;
        // controller-level rejection (underpayment/currency mismatch) marks PENDING -> FAILED by payment.id.
        expect(updateMany).toHaveBeenCalledTimes(1);
        expect(updateMany.mock.calls[0][0].data).toEqual({ status: 'FAILED' });
        expect(updateMany.mock.calls[0][0].where.status).toBe('PENDING');
        expect(mockDb.courseEnrollment.upsert).not.toHaveBeenCalled();
      }
    });

    it('prevents duplicate replay and prevents FAILED callback from overwriting COMPLETED payment', async () => {
      const sig = buildPaymobHmac(baseObj, process.env.PAYMOB_HMAC_SECRET!);
      const updateMany = vi.fn();
      mockDb.$transaction.mockImplementationOnce(async (fn: any) => fn({
        payment: { findFirst: vi.fn().mockResolvedValue({ id: 'p-done', amount: 100, currency: 'EGP', status: 'COMPLETED', userId: 'u1', courseId: 'c1' }), updateMany },
        courseEnrollment: { upsert: mockDb.courseEnrollment.upsert },
      }));
      const resDup = makeRes();
      await handleWebhook({ params: { provider: 'paymob' }, body: { obj: baseObj, hmac: sig }, query: {}, headers: {} } as any, resDup);
      expect(resDup.statusCode).toBe(200);
      expect(updateMany).not.toHaveBeenCalled();
      expect(mockDb.courseEnrollment.upsert).not.toHaveBeenCalled();

      // Verified FAILED callback uses conditional status: 'PENDING' so COMPLETED cannot be downgraded
      const failObj = { ...baseObj, success: false };
      const failSig = buildPaymobHmac(failObj, process.env.PAYMOB_HMAC_SECRET!);
      const failUpdateMany = vi.fn().mockResolvedValue({ count: 0 });
      mockDb.$transaction.mockImplementationOnce(async (fn: any) => fn({
        payment: { updateMany: failUpdateMany },
      }));
      const resFail = makeRes();
      await handleWebhook({ params: { provider: 'paymob' }, body: { obj: failObj, hmac: failSig }, query: {}, headers: {} } as any, resFail);
      expect(resFail.statusCode).toBe(200);
      expect(failUpdateMany).toHaveBeenCalledWith({ where: { providerOrderId: 'ord-99', status: 'PENDING' }, data: { status: 'FAILED' } });
    });
  });

  // ── FINDING D (SEC-02): Exam/Homework Mutations, Grade Tampering & Socket.IO ──
  describe('Finding D (SEC-02): updateExam, createHomework, updateHomework, submitHomework & Socket.IO Sanitization', () => {
    const courseAUuid = '00000000-0000-4000-8000-000000000001';
    const courseBUuid = '00000000-0000-4000-8000-000000000002';

    it('rejects cross-institution updateExam, courseId reassignment, createHomework, and updateHomework (403)', async () => {
      // Cross-institution updateExam
      mockDb.exam.findUnique.mockResolvedValueOnce({ id: 'ex-B', courseId: courseBUuid, course: { id: courseBUuid, teacherId: 't-B', institutionId: 'inst-B' } });
      const resUpdEx = makeRes();
      await updateExam({ params: { id: 'ex-B' }, body: { title: 'Hack', courseId: courseBUuid, duration: 30, questions: [] }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resUpdEx);
      expect(resUpdEx.statusCode).toBe(403);

      // Cross-institution courseId reassignment on updateExam
      mockDb.exam.findUnique.mockResolvedValueOnce({ id: 'ex-A', courseId: courseAUuid, course: { id: courseAUuid, teacherId: 't-A', institutionId: 'inst-A' } });
      mockDb.course.findUnique.mockResolvedValueOnce({ id: courseBUuid, teacherId: 't-B', institutionId: 'inst-B' });
      const resReassign = makeRes();
      await updateExam({ params: { id: 'ex-A' }, body: { title: 'Move', courseId: courseBUuid, duration: 30, questions: [] }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resReassign);
      expect(resReassign.statusCode).toBe(403);

      // Cross-institution createHomework
      mockDb.course.findUnique.mockResolvedValueOnce({ id: courseBUuid, teacherId: 't-B', institutionId: 'inst-B' });
      const resCreateHw = makeRes();
      await createHomework({ body: { title: 'HW B', courseId: courseBUuid, questions: [] }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resCreateHw);
      expect(resCreateHw.statusCode).toBe(403);

      // Cross-institution updateHomework
      mockDb.homework.findUnique.mockResolvedValueOnce({ id: 'hw-B', courseId: courseBUuid, course: { id: courseBUuid, teacherId: 't-B', institutionId: 'inst-B' } });
      const resUpdHw = makeRes();
      await updateHomework({ params: { id: 'hw-B' }, body: { title: 'Edit HW B' }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resUpdHw);
      expect(resUpdHw.statusCode).toBe(403);
    });

    it('sanitizes Socket.IO payloads on exam_created, exam_updated, and homework_assigned (no answer keys/explanations)', async () => {
      const sensitiveQ = [{ id: 1, text: '2+2?', type: 'mcq', options: ['3', '4'], correct: 1, correctAnswer: '4', solutionSteps: ['add'], explanation: 'secret' }];

      mockDb.course.findUnique.mockResolvedValueOnce({ id: courseAUuid, teacherId: 't-A', institutionId: 'inst-A' });
      mockDb.exam.create.mockResolvedValueOnce({ id: 'ex-1', title: 'Exam 1', courseId: courseAUuid, duration: 30, questions: sensitiveQ });
      mockDb.assessment.create.mockResolvedValueOnce({});
      await createExam({ body: { title: 'Exam 1', courseId: courseAUuid, duration: 30, questions: sensitiveQ }, user: { userId: 't-A', role: 'TEACHER', institutionId: 'inst-A' } } as any, makeRes());
      const [ev1, payload1] = mockEmit.mock.calls.find(c => c[0] === 'exam_created')!;
      expect(ev1).toBe('exam_created');
      expect(payload1.questions[0].correct).toBeUndefined();
      expect(payload1.questions[0].correctAnswer).toBeUndefined();
      expect(payload1.questions[0].solutionSteps).toBeUndefined();
      expect(payload1.questions[0].explanation).toBeUndefined();

      mockEmit.mockClear();
      mockDb.course.findUnique.mockResolvedValueOnce({ id: courseAUuid, teacherId: 't-A', institutionId: 'inst-A' });
      mockDb.homework.create.mockResolvedValueOnce({ id: 'hw-1', title: 'HW 1', courseId: courseAUuid, questions: sensitiveQ });
      mockDb.assessment.create.mockResolvedValueOnce({});
      await createHomework({ body: { title: 'HW 1', courseId: courseAUuid, questions: sensitiveQ }, user: { userId: 't-A', role: 'TEACHER', institutionId: 'inst-A' } } as any, makeRes());
      const [ev2, payload2] = mockEmit.mock.calls.find(c => c[0] === 'homework_assigned')!;
      expect(ev2).toBe('homework_assigned');
      expect(payload2.questions[0].correct).toBeUndefined();
      expect(payload2.questions[0].explanation).toBeUndefined();
    });

    it('submitHomework blocks client grade tampering on non-MCQ (saves null) and computes authoritative grade on MCQ', async () => {
      // Non-MCQ homework: client attempts grade: 100 -> must persist null
      mockDb.homework.findUnique.mockResolvedValueOnce({ id: 'hw-file', title: 'Essay', courseId: courseAUuid, lessonId: null, questions: [], course: { id: courseAUuid, teacherId: 't-A', institutionId: 'inst-A' } });
      mockCheckEnrollment.mockResolvedValueOnce(true);
      mockDb.submission.create.mockImplementationOnce(({ data }: any) => Promise.resolve({ id: 'sub-1', ...data }));
      mockDb.user.findUnique.mockResolvedValueOnce({ id: 'stu-1', parentId: null });
      const resTamper = makeRes();
      await submitHomework({ params: { id: 'hw-file' }, body: { grade: 100, url: '/uploads/essay.pdf' }, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-A' } } as any, resTamper);
      expect(resTamper.statusCode).toBe(201);
      expect(resTamper.body.grade).toBeNull();

      // MCQ homework: wrong answer with client grade: 100 -> must compute 0
      mockDb.homework.findUnique.mockResolvedValueOnce({ id: 'hw-mcq', title: 'Quiz', courseId: courseAUuid, lessonId: null, questions: [{ id: 1, correct: 1 }], course: { id: courseAUuid, teacherId: 't-A', institutionId: 'inst-A' } });
      mockCheckEnrollment.mockResolvedValueOnce(true);
      mockDb.submission.create.mockImplementationOnce(({ data }: any) => Promise.resolve({ id: 'sub-2', ...data }));
      mockDb.user.findUnique.mockResolvedValueOnce({ id: 'stu-1', parentId: null });
      const resMcq = makeRes();
      await submitHomework({ params: { id: 'hw-mcq' }, body: { grade: 100, answers: [{ questionId: 1, selectedOption: 0 }] }, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-A' } } as any, resMcq);
      expect(resMcq.statusCode).toBe(201);
      expect(resMcq.body.grade).toBe(0);
    });
  });

  // ── FINDING E (SEC-04): Complete Video Authentication Coverage ──────────────
  describe('Finding E (SEC-04): HLS/Stream Auth, Encoded Paths, mustChangePassword & Prod Secrets', () => {
    it('rejects ordinary Bearer JWT on /hls, URL-encoded %2fstream, and trailing slash; accepts valid video ticket on /hls', async () => {
      const apiJwt = jwt.sign({ userId: 'stu-1', role: 'ONLINE_STUDENT' }, process.env.JWT_SECRET!);

      for (const badUrl of ['/api/courses/lessons/l1/hls/index.m3u8', '/api/courses/lessons/l1/stream/', '/api/courses/lessons/l1%2fstream']) {
        const res = makeRes();
        const next = vi.fn();
        await verifyToken({ originalUrl: badUrl, path: badUrl, headers: { authorization: `Bearer ${apiJwt}` }, query: {} } as any, res, next);
        expect(res.statusCode).toBe(401);
        expect(next).not.toHaveBeenCalled();
      }

      // Valid video ticket accepted on /hls when user active & mustChangePassword=false
      const validTicket = generateVideoTicket({ userId: 'stu-1', lessonId: 'l1', role: 'ONLINE_STUDENT' });
      mockAuthState.mockResolvedValueOnce({ success: true, user: { id: 'stu-1', role: 'ONLINE_STUDENT', email: 's@a.invalid', institutionId: 'inst-A', mustChangePassword: false } });
      const resOk = makeRes();
      const nextOk = vi.fn();
      await verifyToken({ originalUrl: `/api/courses/lessons/l1/hls/index.m3u8?token=${validTicket}`, path: '/lessons/l1/hls/index.m3u8', headers: {}, query: { token: validTicket } } as any, resOk, nextOk);
      expect(nextOk).toHaveBeenCalled();
    });

    it('enforces mustChangePassword=true (403), deleted account (401), and fails closed in production when VIDEO_TOKEN_SECRET missing or equal to JWT_SECRET', async () => {
      const validTicket = generateVideoTicket({ userId: 'stu-temp', lessonId: 'l1' });
      mockAuthState.mockResolvedValueOnce({ success: true, user: { id: 'stu-temp', role: 'ONLINE_STUDENT', email: 't@a.invalid', institutionId: 'inst-A', mustChangePassword: true } });
      const resMcp = makeRes();
      const nextMcp = vi.fn();
      await verifyToken({ originalUrl: `/api/courses/lessons/l1/stream?token=${validTicket}`, path: '/lessons/l1/stream', headers: {}, query: { token: validTicket } } as any, resMcp, nextMcp);
      expect(resMcp.statusCode).toBe(403);
      expect(resMcp.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

      mockAuthState.mockResolvedValueOnce({ success: false, status: 401, message: 'Deleted', code: 'ACCOUNT_DELETED' });
      const resDel = makeRes();
      await verifyToken({ originalUrl: `/api/courses/lessons/l1/stream?token=${validTicket}`, path: '/lessons/l1/stream', headers: {}, query: { token: validTicket } } as any, resDel, vi.fn());
      expect(resDel.statusCode).toBe(401);

      // Production missing VIDEO_TOKEN_SECRET -> throws (fail-closed)
      process.env.NODE_ENV = 'production';
      delete process.env.VIDEO_TOKEN_SECRET;
      expect(() => generateVideoTicket({ userId: 'u1', lessonId: 'l1' })).toThrow(/VIDEO_TOKEN_SECRET/);

      // Production VIDEO_TOKEN_SECRET === JWT_SECRET -> throws (fail-closed)
      process.env.VIDEO_TOKEN_SECRET = process.env.JWT_SECRET;
      expect(() => generateVideoTicket({ userId: 'u1', lessonId: 'l1' })).toThrow(/distinct from JWT_SECRET/);
    });
  });
});
