import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

const { mockDb, mockCheckEnrollment } = vi.hoisted(() => ({
  mockDb: {
    exam: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn() },
    assessment: { findMany: vi.fn(), findUnique: vi.fn() },
    assessmentAttempt: { findMany: vi.fn() },
    homework: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn() },
    course: { findFirst: vi.fn(), findUnique: vi.fn() },
    questionBank: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
    payment: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
    courseEnrollment: { upsert: vi.fn() },
    $transaction: vi.fn(),
  },
  mockCheckEnrollment: vi.fn(),
}));

vi.mock('../../packages/database/src/index.js', () => ({ db: mockDb }));
vi.mock('./src/utils/enrollment.js', () => ({ checkUserEnrollment: mockCheckEnrollment }));
vi.mock('./src/socket.js', () => ({ io: { to: vi.fn(() => ({ emit: vi.fn() })) } }));

import { getAllExams, getExamsByCourse, getExamDetails, createExam, deleteExam } from './src/controllers/exam.controller.js';
import { getAllHomeworks, getHomeworkDetails, deleteHomework } from './src/controllers/homework.controller.js';
import { getQuestions, createQuestion, deleteQuestion } from './src/controllers/question.controller.js';
import { createPayment, handleWebhook } from './src/controllers/payment.controller.js';
import { generateVideoTicket, verifyVideoTicket } from './src/services/videoToken.service.js';
import { verifyToken } from './src/middlewares/auth.middleware.js';
import { generateSafeStorageFilename, validateMagicBytes, SAFE_STATIC_UPLOAD_EXTENSIONS } from './src/middlewares/upload.middleware.js';
import { uploadBuffer } from './src/services/storage.adapter.js';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined };
  res.status = vi.fn((code: number) => { res.statusCode = code; return res; });
  res.json = vi.fn((payload: any) => { res.body = payload; return res; });
  return res;
}

describe('SEC-02 / SEC-03 / SEC-04 / SEC-05 / SEC-07: Course Service Security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = 'test-course-jwt-secret-1234567890';
    process.env.VIDEO_TOKEN_SECRET = 'test-video-ticket-secret-9876543210';
    process.env.NODE_ENV = 'test';
  });

  it('SEC-02: getAllExams denies unauthorized roles/missing tenant and strips examAccessCode for students', async () => {
    const resNoTenant = makeRes();
    await getAllExams({ query: {}, user: { userId: 'a1', role: 'ADMIN', isPrimaryManager: true, institutionId: null } } as any, resNoTenant);
    expect(resNoTenant.statusCode).toBe(403);

    const resAccountant = makeRes();
    await getAllExams({ query: {}, user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-A' } } as any, resAccountant);
    expect(resAccountant.statusCode).toBe(403);

    mockDb.exam.findMany.mockResolvedValueOnce([
      { id: 'ex-1', title: 'Exam 1', questions: [{ text: '2+2', correctAnswer: '4', solutionSteps: ['add'] }], attempts: [] }
    ]);
    mockDb.assessment.findMany.mockResolvedValueOnce([{ id: 'ex-1', allowExternalStudents: true, examAccessCode: 'SECRET-CODE', allowedIps: '1.2.3.4' }]);
    mockDb.exam.count.mockResolvedValueOnce(1);

    const resStu = makeRes();
    await getAllExams({ query: {}, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-A' } } as any, resStu);
    expect(resStu.statusCode).toBe(200);
    expect(resStu.body.data[0].examAccessCode).toBeNull();
    expect(resStu.body.data[0].allowedIps).toBeNull();
    expect(resStu.body.data[0].questions[0].correctAnswer).toBeUndefined();
    expect(resStu.body.data[0].questions[0].solutionSteps).toBeUndefined();
  });

  it('SEC-02: getExamsByCourse blocks cross-tenant course and strips answers for enrolled student', async () => {
    mockDb.course.findFirst.mockResolvedValueOnce(null);
    const resCross = makeRes();
    await getExamsByCourse({ params: { courseId: 'c-inst-B' }, user: { userId: 'stu-A', role: 'ONLINE_STUDENT', institutionId: 'inst-A' } } as any, resCross);
    expect(resCross.statusCode).toBe(404);

    mockDb.course.findFirst.mockResolvedValueOnce({ id: 'c-inst-A', teacherId: 't-A', institutionId: 'inst-A' });
    mockCheckEnrollment.mockResolvedValueOnce(true);
    mockDb.exam.findMany.mockResolvedValueOnce([
      { id: 'ex-1', questions: [{ text: 'Q1', correctAnswer: 'A', solutionSteps: ['step1'] }] }
    ]);
    const resStu = makeRes();
    await getExamsByCourse({ params: { courseId: 'c-inst-A' }, user: { userId: 'stu-A', role: 'ONLINE_STUDENT', institutionId: 'inst-A' } } as any, resStu);
    expect(resStu.statusCode).toBe(200);
    expect(resStu.body[0].questions[0].correctAnswer).toBeUndefined();
    expect(resStu.body[0].questions[0].solutionSteps).toBeUndefined();
  });

  it('SEC-02: getExamDetails & getAllHomeworks enforce institutionId isolation', async () => {
    mockDb.exam.findUnique.mockResolvedValueOnce({ id: 'ex-B', courseId: 'c-B', course: { id: 'c-B', teacherId: 't-B', institutionId: 'inst-B' } });
    mockDb.assessment.findUnique.mockResolvedValueOnce({ allowExternalStudents: false });
    const resCrossExam = makeRes();
    await getExamDetails({ params: { id: 'ex-B' }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resCrossExam);
    expect(resCrossExam.statusCode).toBe(403);

    const resAccHw = makeRes();
    await getAllHomeworks({ query: {}, user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-A' } } as any, resAccHw);
    expect(resAccHw.statusCode).toBe(403);
  });

  it('SEC-03: Payment webhooks fail closed when secrets missing, reject forged callbacks without mutating DB, and block cross-tenant courseId', async () => {
    // Missing secret -> 503
    delete process.env.PAYMOB_HMAC_SECRET;
    const res503 = makeRes();
    await handleWebhook({ params: { provider: 'paymob' }, body: { obj: { order: { id: 'ord-1' }, success: true } }, query: {}, headers: {} } as any, res503);
    expect(res503.statusCode).toBe(503);
    expect(mockDb.payment.update).not.toHaveBeenCalled();

    // Forged invalid signature -> 400 and NEVER marks payment FAILED
    process.env.PAYMOB_HMAC_SECRET = 'synthetic-paymob-hmac-secret';
    process.env.PAYMOB_INTEGRATION_ID = '2';
    const resForged = makeRes();
    await handleWebhook(
      { params: { provider: 'paymob' }, body: { obj: { order: { id: 'ord-1' }, success: false }, hmac: 'forged-sig' }, query: {}, headers: {} } as any,
      resForged
    );
    expect(resForged.statusCode).toBe(400);
    expect(mockDb.payment.update).not.toHaveBeenCalled();

    // Valid synthetic Paymob HMAC -> 200 idempotent fulfillment
    const obj = {
      amount_cents: 10000, created_at: '2026-12-15', currency: 'EGP', error_occured: false,
      has_parent_transaction: false, id: 1, integration_id: 2, is_3d_secure: true, is_auth: false,
      is_capture: false, is_refunded: false, is_standalone_payment: true, is_voided: false,
      order: { id: 'ord-valid-1' }, owner: 3, pending: false,
      source_data: { pan: '1234', sub_type: 'Visa', type: 'card' }, success: true,
    };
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
    const validHmac = crypto.createHmac('sha512', process.env.PAYMOB_HMAC_SECRET).update(concat).digest('hex');

    const mockUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    mockDb.$transaction.mockImplementationOnce(async (fn: any) => fn({
      payment: { findFirst: vi.fn().mockResolvedValue({ id: 'p1', amount: 100, currency: 'EGP', status: 'PENDING', userId: 'u1', courseId: 'c1' }), updateMany: mockUpdateMany },
      courseEnrollment: { upsert: mockDb.courseEnrollment.upsert },
    }));
    const resValid = makeRes();
    await handleWebhook({ params: { provider: 'paymob' }, body: { obj, hmac: validHmac }, query: {}, headers: {} } as any, resValid);
    expect(resValid.statusCode).toBe(200);
    expect(mockUpdateMany).toHaveBeenCalledWith({ where: { id: 'p1', status: 'PENDING' }, data: { status: 'COMPLETED' } });

    // Cross-tenant courseId in createPayment -> 403
    mockDb.course.findUnique.mockResolvedValueOnce({ id: 'c-inst-B', institutionId: 'inst-B', price: 100 });
    const resCrossPay = makeRes();
    await createPayment(
      { body: { provider: 'paymob', courseId: 'c-inst-B' }, user: { userId: 'stu-A', email: 's@a.invalid', institutionId: 'inst-A' } } as any,
      resCrossPay
    );
    expect(resCrossPay.statusCode).toBe(403);
  });

  it('SEC-04: Video tickets use isolated secret — rejected by JWT_SECRET and ordinary JWT rejected by verifyVideoTicket', () => {
    const ticket = generateVideoTicket({ userId: 'stu-1', lessonId: 'lesson-42', role: 'ONLINE_STUDENT' });
    expect(() => jwt.verify(ticket, process.env.JWT_SECRET!)).toThrow();
    expect(verifyVideoTicket(ticket, 'lesson-42')?.userId).toBe('stu-1');
    expect(verifyVideoTicket(ticket, 'lesson-99')).toBeNull();

    const apiJwt = jwt.sign({ userId: 'stu-1', role: 'ONLINE_STUDENT' }, process.env.JWT_SECRET!);
    expect(verifyVideoTicket(apiJwt, 'lesson-42')).toBeNull();
  });

  it('SEC-05: Upload sanitization rejects HTML/SVG/double extensions and validates magic bytes', () => {
    const safeName = generateSafeStorageFilename('image/png');
    expect(safeName.endsWith('.png')).toBe(true);
    expect(() => generateSafeStorageFilename('text/html')).toThrow();
    expect(() => generateSafeStorageFilename('image/svg+xml')).toThrow();
    expect(SAFE_STATIC_UPLOAD_EXTENSIONS.has('.html')).toBe(false);
    expect(SAFE_STATIC_UPLOAD_EXTENSIONS.has('.svg')).toBe(false);

    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const htmlSpoofBuf = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
    expect(validateMagicBytes(pngBuf, 'image/png')).toBe(true);
    expect(validateMagicBytes(htmlSpoofBuf, 'image/png')).toBe(false);
  });

  it('SEC-07: QuestionBank denies cross-institution deletion and non-primary ADMIN access', async () => {
    const resNonPm = makeRes();
    await getQuestions({ query: {}, user: { userId: 'a1', role: 'ADMIN', isPrimaryManager: false, institutionId: 'inst-A' } } as any, resNonPm);
    expect(resNonPm.statusCode).toBe(403);

    mockDb.questionBank.findUnique.mockResolvedValueOnce({ id: 'q-B', creatorId: 't-B', institutionId: 'inst-B' });
    const resDel = makeRes();
    await deleteQuestion({ params: { id: 'q-B' }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resDel);
    expect(resDel.statusCode).toBe(403);
    expect(mockDb.questionBank.delete).not.toHaveBeenCalled();

    // Phase 1.5 SEC-07: Fail-closed when question institutionId is null
    mockDb.questionBank.findUnique.mockResolvedValueOnce({ id: 'q-null', creatorId: 't-B', institutionId: null, creator: { institutionId: null } });
    const resDelNull = makeRes();
    await deleteQuestion({ params: { id: 'q-null' }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resDelNull);
    expect(resDelNull.statusCode).toBe(403);
  });

  it('Phase 1.5 SEC-02: createExam/deleteExam/deleteHomework deny cross-tenant mutations & getHomeworkDetails isolates submissions', async () => {
    mockDb.course.findUnique.mockResolvedValueOnce({ id: '00000000-0000-4000-8000-000000000010', teacherId: 't-B', institutionId: 'inst-B' });
    const resCreateEx = makeRes();
    await createExam({
      body: { title: 'Cross Exam', courseId: '00000000-0000-4000-8000-000000000010', duration: 30, questions: [] },
      user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' },
    } as any, resCreateEx);
    expect(resCreateEx.statusCode).toBe(403);

    mockDb.exam.findUnique.mockResolvedValueOnce({ id: 'ex-B', course: { id: 'c-B', teacherId: 't-B', institutionId: 'inst-B' } });
    const resDelEx = makeRes();
    await deleteExam({ params: { id: 'ex-B' }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resDelEx);
    expect(resDelEx.statusCode).toBe(403);

    mockDb.homework.findUnique.mockResolvedValueOnce({ id: 'hw-B', course: { id: 'c-B', teacherId: 't-B', institutionId: 'inst-B' } });
    const resDelHw = makeRes();
    await deleteHomework({ params: { id: 'hw-B' }, user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resDelHw);
    expect(resDelHw.statusCode).toBe(403);

    // getHomeworkDetails scopes submissions to studentId for students
    mockDb.homework.findUnique.mockResolvedValueOnce({
      id: 'hw-A', courseId: 'c-A', lessonId: null, questions: [{ text: 'Q', correct: 0, explanation: 'secret' }],
      course: { id: 'c-A', teacherId: 't-A', institutionId: 'inst-A' }, submissions: [],
    });
    mockCheckEnrollment.mockResolvedValueOnce(true);
    const resHwDet = makeRes();
    await getHomeworkDetails({ params: { id: 'hw-A' }, user: { userId: 'stu-A', role: 'ONLINE_STUDENT', institutionId: 'inst-A' } } as any, resHwDet);
    expect(resHwDet.statusCode).toBe(200);
    expect(resHwDet.body.questions[0].explanation).toBeUndefined();
    const hwCall = mockDb.homework.findUnique.mock.calls[mockDb.homework.findUnique.mock.calls.length - 1][0];
    expect(hwCall.include.submissions).toEqual({ where: { studentId: 'stu-A' } });
  });

  it('Phase 1.5 SEC-04: verifyToken blocks ?x=/stream&token=<JWT> spoofing AND blocks ordinary Bearer JWT on /lessons/:id/stream', async () => {
    const apiJwt = jwt.sign({ userId: 'stu-1', role: 'ONLINE_STUDENT' }, process.env.JWT_SECRET!);
    const resSpoof = makeRes();
    const next1 = vi.fn();
    await verifyToken({ originalUrl: '/api/courses?x=/stream&token=' + apiJwt, path: '/api/courses', headers: {}, query: { x: '/stream', token: apiJwt } } as any, resSpoof, next1);
    expect(resSpoof.statusCode).toBe(401);
    expect(next1).not.toHaveBeenCalled();

    const resBearerOnStream = makeRes();
    const next2 = vi.fn();
    await verifyToken({ originalUrl: '/api/courses/lessons/lesson-1/stream', path: '/lessons/lesson-1/stream', headers: { authorization: `Bearer ${apiJwt}` }, query: {} } as any, resBearerOnStream, next2);
    expect(resBearerOnStream.statusCode).toBe(401);
    expect(resBearerOnStream.body.code).toBe('INVALID_VIDEO_TICKET');
    expect(next2).not.toHaveBeenCalled();
  });

  it('Phase 1.5 SEC-05: storage.adapter uploadBuffer rejects spoofed HTML magic bytes in real upload path', async () => {
    const htmlBuf = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
    await expect(uploadBuffer(htmlBuf, 'evil.html', 'image/png', 'assessment-assets')).rejects.toThrow(/magic bytes/i);
  });
});
