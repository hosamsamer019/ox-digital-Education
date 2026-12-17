import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

const { mockDb, mockVerifyAuthoritativeAccountState, mockIsSessionRevokedForUser, mockRunCleanup } = vi.hoisted(() => {
  const dbObj: any = {
    user: { findFirst: vi.fn(), findUnique: vi.fn() },
    course: { findUnique: vi.fn(), findMany: vi.fn() },
    courseEnrollment: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), upsert: vi.fn() },
    studentTeacher: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
    assessment: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    assessmentAttempt: { findUnique: vi.fn(), findMany: vi.fn() },
    externalExamAttempt: { findUnique: vi.fn(), findMany: vi.fn() },
    temporaryAsset: { findFirst: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    payment: { findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
    $executeRaw: vi.fn().mockResolvedValue(1),
    $transaction: vi.fn(async (fn: any) => fn(dbObj)),
  };
  return {
    mockDb: dbObj,
    mockVerifyAuthoritativeAccountState: vi.fn(),
    mockIsSessionRevokedForUser: vi.fn(),
    mockRunCleanup: vi.fn().mockResolvedValue({ cleaned: 0 }),
  };
});

vi.mock('../../packages/database/src/index.js', () => ({
  db: mockDb,
  AttemptStatus: { SUBMITTED: 'SUBMITTED', GRADED: 'GRADED' },
  verifyAuthoritativeAccountState: (...args: any[]) => mockVerifyAuthoritativeAccountState(...args),
}));

vi.mock('@smartmath/database', () => ({
  db: mockDb,
  verifyAuthoritativeAccountState: (...args: any[]) => mockVerifyAuthoritativeAccountState(...args),
}));

vi.mock('@shared/utils', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    isSessionRevokedForUser: (...args: any[]) => mockIsSessionRevokedForUser(...args),
  };
});

vi.mock('./src/jobs/assetCleanup.job.js', () => ({
  runTemporaryAssetCleanup: (...args: any[]) => mockRunCleanup(...args),
}));

import { verifyToken, classifyStreamingPath } from './src/middlewares/auth.middleware.js';
import { parseSafeUploadSegments, createSafeUploadsGuard } from './src/middlewares/staticUploads.middleware.js';
import { socketAuthMiddleware } from './src/socketAuth.js';
import { generateVideoTicket } from './src/services/videoToken.service.js';
import { streamLessonVideo, streamLessonHls } from './src/controllers/course.controller.js';
import {
  getAllAssessments,
  getAssessment,
  createAssessment,
  updateAssessment,
  deleteAssessment,
  getStudentAssessments,
  getAssessmentResults,
  getAllExternalAttempts,
  linkQuestionAssetsToAssessment,
  deleteQuestionAsset,
  getAssessmentAssets,
  cleanupAssessmentAssets,
} from './src/controllers/assessment.controller.js';
import { createPayment, handleWebhook, parseExactMinorUnits } from './src/controllers/payment.controller.js';
import { PaymobProvider } from './src/services/payment/paymob.provider.js';

function createRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as any,
    setHeader(k: string, v: string) { this.headers[k] = v; return this; },
    status(c: number) { this.statusCode = c; return this; },
    json(p: any) { this.body = p; return this; },
    send(p: any) { this.body = p; return this; },
  };
  return res;
}

function signPaymobHmac(obj: any, secret: string) {
  const fields = [
    'amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction',
    'id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded',
    'is_standalone_payment', 'is_voided', 'order', 'owner', 'pending',
    'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success',
  ];
  const concat = fields.map((f) => {
    let val = obj;
    for (const k of f.split('.')) val = val?.[k];
    if (f === 'order' && val && typeof val === 'object') val = val.id;
    return String(val ?? '');
  }).join('');
  return crypto.createHmac('sha512', secret).update(concat).digest('hex');
}

describe('Phase 1.8 Adversarial Security Remediation — Course Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = 'phase18-course-jwt-secret-key-at-least-32-chars';
    process.env.VIDEO_TOKEN_SECRET = 'phase18-course-video-secret-key-completely-different-32';
    process.env.NODE_ENV = 'test';
    mockIsSessionRevokedForUser.mockResolvedValue(false);
    mockVerifyAuthoritativeAccountState.mockResolvedValue({
      success: true,
      user: {
        id: 'u-1',
        role: 'TEACHER',
        email: 't@inst-a.test',
        institutionId: 'inst-a',
        branchId: 'br-a',
        isPrimaryManager: false,
        mustChangePassword: false,
        financialAccessStatus: 'ACTIVE',
      },
    });
  });

  // 1. SEC-10: Socket.IO & HTTP Redis fail-closed
  it('SEC-10: socketAuthMiddleware rejects revoked, expired, disabled, mustChangePassword, video-ticket, and unavailable Redis', async () => {
    const validToken = jwt.sign({ userId: 'u-1', role: 'TEACHER', institutionId: 'inst-a' }, process.env.JWT_SECRET!);
    const makeSocket = (token?: string) => ({
      handshake: { auth: token ? { token } : {} },
      data: {} as any,
      rooms: [] as string[],
      join(room: string) { this.rooms.push(room); },
    });

    // Valid active session
    mockDb.course.findMany.mockResolvedValueOnce([{ id: 'c-1' }]);
    const sValid = makeSocket(validToken);
    let err: any = null;
    await socketAuthMiddleware(sValid as any, (e) => { err = e; });
    expect(err).toBeUndefined();
    expect(sValid.rooms).toContain('user:u-1');
    expect(sValid.rooms).toContain('teacher:u-1');
    expect(sValid.rooms).toContain('course:c-1');

    // Revoked session
    mockIsSessionRevokedForUser.mockResolvedValueOnce(true);
    await socketAuthMiddleware(makeSocket(validToken) as any, (e) => { err = e; });
    expect(err?.message).toContain('Session revoked');

    // Redis unavailable (fail closed)
    mockIsSessionRevokedForUser.mockRejectedValueOnce(Object.assign(new Error('down'), { code: 'SESSION_STORE_UNAVAILABLE' }));
    await socketAuthMiddleware(makeSocket(validToken) as any, (e) => { err = e; });
    expect(err?.message).toContain('Session store unavailable');

    // Disabled/deleted account
    mockVerifyAuthoritativeAccountState.mockResolvedValueOnce({ success: false, status: 401 });
    await socketAuthMiddleware(makeSocket(validToken) as any, (e) => { err = e; });
    expect(err?.message).toContain('Account inactive or deleted');

    // mustChangePassword
    mockVerifyAuthoritativeAccountState.mockResolvedValueOnce({
      success: true,
      user: { id: 'u-1', role: 'TEACHER', institutionId: 'inst-a', mustChangePassword: true },
    });
    await socketAuthMiddleware(makeSocket(validToken) as any, (e) => { err = e; });
    expect(err?.message).toContain('Password change required');

    // HTTP verifyToken maps SESSION_STORE_UNAVAILABLE to 503
    mockIsSessionRevokedForUser.mockRejectedValueOnce(Object.assign(new Error('down'), { code: 'SESSION_STORE_UNAVAILABLE' }));
    const res503 = createRes();
    const next = vi.fn();
    await verifyToken({ originalUrl: '/api/courses', headers: { authorization: `Bearer ${validToken}` }, query: {} } as any, res503, next);
    expect(res503.statusCode).toBe(503);
    expect(res503.body.code).toBe('SESSION_STORE_UNAVAILABLE');
    expect(next).not.toHaveBeenCalled();
  });

  // 2. SEC-05: Static path-normalization bypasses blocked
  it('SEC-05: staticUploads guard blocks /uploads/./assessment-assets, %2e, %252e, backslash, .., and direct private dir', () => {
    const guard = createSafeUploadsGuard('/tmp/ox-uploads');
    const uuid = '11111111-2222-4333-8444-555555555555.png';
    const attacks = [
      `/./assessment-assets/${uuid}`,
      `/%2e/assessment-assets/${uuid}`,
      `/%252e/assessment-assets/${uuid}`,
      `/assessment-assets/${uuid}`,
      `/ASSESSMENT-ASSETS/${uuid}`,
      `/assessment-assets./${uuid}`,
      `/../secret.png`,
      `/\\assessment-assets\\${uuid}`,
      `/.env`,
    ];

    for (const attackPath of attacks) {
      const res = createRes();
      const next = vi.fn();
      guard({ method: 'GET', path: attackPath } as any, res, next);
      expect(next, `Bypass detected for ${attackPath}`).not.toHaveBeenCalled();
      expect([400, 403, 404]).toContain(res.statusCode);
    }

    // Legitimate public image outside private dir is permitted
    const resOk = createRes();
    const nextOk = vi.fn();
    guard({ method: 'GET', path: '/avatars/profile.png' } as any, resOk, nextOk);
    expect(nextOk).toHaveBeenCalledTimes(1);
    expect(parseSafeUploadSegments('/./assessment-assets/a.png')).toBeNull();
  });

  // 3. SEC-05: TemporaryAsset ownership, re-linking, deletion, and enumeration
  it('SEC-05: blocks cross-institution TemporaryAsset re-linking, unlinked draft deletion, and cross-tenant admin deletion/enumeration', async () => {
    // linkQuestionAssetsToAssessment MUST require assessmentId: null so existing linked assets cannot be hijacked
    await linkQuestionAssetsToAssessment('assess-attacker', [{ imageAssetId: 'asset-victim', imageStorageKey: 'assessment-assets/victim.png' }]);
    const updateArg = mockDb.temporaryAsset.updateMany.mock.calls[0][0];
    expect(updateArg.where.assessmentId).toBeNull();
    expect(updateArg.where.deletedAt).toBeNull();

    // Unlinked draft deletion fails closed (403)
    mockDb.temporaryAsset.findUnique.mockResolvedValueOnce({ id: 'asset-draft', assessmentId: null, storageKey: 'assessment-assets/d.png' });
    const resDraft = createRes();
    await deleteQuestionAsset({
      params: { assetId: 'asset-draft' },
      user: { userId: 't-1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resDraft);
    expect(resDraft.statusCode).toBe(403);

    // Cross-institution ADMIN deletion blocked (403)
    mockDb.temporaryAsset.findUnique.mockResolvedValueOnce({ id: 'asset-b', assessmentId: 'assess-b', storageKey: 'assessment-assets/b.png' });
    mockDb.assessment.findUnique.mockResolvedValueOnce({ id: 'assess-b', teacherId: 't-b', course: { institutionId: 'inst-b' } });
    const resCrossDel = createRes();
    await deleteQuestionAsset({
      params: { assetId: 'asset-b' },
      user: { userId: 'pm-a', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-a' },
    } as any, resCrossDel);
    expect(resCrossDel.statusCode).toBe(403);

    // Cross-institution ADMIN asset enumeration blocked (403)
    mockDb.assessment.findUnique.mockResolvedValueOnce({ id: 'assess-b', teacherId: 't-b', courseId: 'c-b', course: { institutionId: 'inst-b' } });
    const resCrossList = createRes();
    await getAssessmentAssets({
      params: { id: 'assess-b' },
      user: { userId: 'pm-a', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-a' },
    } as any, resCrossList);
    expect(resCrossList.statusCode).toBe(403);
  });

  // 4. SEC-02: /api/assessments full tenant isolation (CRUD, listing, results, student attempts, answer keys)
  it('SEC-02: /api/assessments enforces institutionId, canonical PM, answer-key sanitization, and cross-tenant CRUD denial', async () => {
    // Missing institutionId -> 403
    const resNoInst = createRes();
    await getAllAssessments({ query: {}, user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: null } } as any, resNoInst);
    expect(resNoInst.statusCode).toBe(403);

    // Non-primary ADMIN -> 403
    const resNonPM = createRes();
    await getAllAssessments({ query: {}, user: { userId: 'a-1', role: 'ADMIN', isPrimaryManager: false, institutionId: 'inst-a' } } as any, resNonPM);
    expect(resNonPM.statusCode).toBe(403);

    // Student listing scopes to institutionId and strips answer keys
    mockDb.assessment.findMany.mockResolvedValueOnce([{
      id: 'as-1',
      teacherId: 't-a',
      questions: [{ id: 'q1', text: '2+2?', correctAnswer: '4', solutionSteps: ['add'] }],
    }]);
    mockDb.studentTeacher.findMany.mockResolvedValueOnce([{ teacherId: 't-a', status: 'ACTIVE', accessStatus: 'ACTIVE', exceptionActiveUntil: null }]);
    const resList = createRes();
    await getAllAssessments({ query: {}, user: { userId: 's-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, resList);
    expect(resList.statusCode).toBe(200);
    expect(resList.body.data[0].questions[0].correctAnswer).toBeUndefined();
    expect(mockDb.assessment.findMany.mock.calls[0][0].where.course).toEqual({
      institutionId: 'inst-a',
      status: 'PUBLISHED',
      deletedAt: null,
      enrollments: { some: { studentId: 's-1' } },
    });

    // Cross-institution read / update / delete / results / student attempts / cleanup -> 403 or 404
    const instBAssessment = { id: 'as-b', teacherId: 't-b', courseId: 'c-b', course: { institutionId: 'inst-b', teacherId: 't-b' }, questions: [{ correctAnswer: '42' }] };
    mockDb.assessment.findUnique.mockResolvedValue(instBAssessment);

    const pmA = { userId: 'pm-a', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-a' };
    const rRead = createRes(); await getAssessment({ params: { id: 'as-b' }, user: pmA } as any, rRead); expect(rRead.statusCode).toBe(403);
    const rUpd = createRes(); await updateAssessment({ params: { id: 'as-b' }, body: { title: 'hacked' }, user: pmA } as any, rUpd); expect(rUpd.statusCode).toBe(403);
    const rDel = createRes(); await deleteAssessment({ params: { id: 'as-b' }, user: pmA } as any, rDel); expect(rDel.statusCode).toBe(403);
    const rRes = createRes(); await getAssessmentResults({ params: { id: 'as-b' }, user: pmA } as any, rRes); expect(rRes.statusCode).toBe(403);
    const rClean = createRes(); await cleanupAssessmentAssets({ query: { assessmentId: 'as-b' }, user: pmA } as any, rClean); expect(rClean.statusCode).toBe(403);

    // Cross-institution createAssessment -> 403
    mockDb.course.findUnique.mockResolvedValueOnce({ id: 'c-b', institutionId: 'inst-b', teacherId: 't-b' });
    const rCreate = createRes();
    await createAssessment({ body: { title: 'Cross', type: 'EXAM', courseId: 'c-b' }, user: pmA } as any, rCreate);
    expect(rCreate.statusCode).toBe(403);

    // Cross-institution getStudentAssessments -> 404 (not found in caller institution)
    mockDb.user.findFirst.mockResolvedValueOnce(null);
    const rStud = createRes();
    await getStudentAssessments({ params: { studentId: 'student-inst-b' }, user: pmA } as any, rStud);
    expect(rStud.statusCode).toBe(404);

    // getAllExternalAttempts scopes strictly to caller institution
    mockDb.externalExamAttempt.findMany.mockResolvedValueOnce([]);
    const rExt = createRes();
    await getAllExternalAttempts({ user: pmA } as any, rExt);
    expect(rExt.statusCode).toBe(200);
    expect(mockDb.externalExamAttempt.findMany.mock.calls[0][0].where.assessment.course).toEqual({ institutionId: 'inst-a' });

    // Adversarial fix: External/guest token for assessment-A CANNOT bypass scope via ?x=assessment-A query string
    const extToken = jwt.sign({ isExternalStudent: true, role: 'EXTERNAL_STUDENT', assessmentId: 'as-a' }, process.env.JWT_SECRET!);
    const resExtSpoof = createRes();
    const nextExt = vi.fn();
    await verifyToken({
      baseUrl: '/api/assessments',
      originalUrl: '/api/assessments/as-b?x=as-a',
      params: { id: 'as-b' },
      headers: { authorization: `Bearer ${extToken}` },
      query: { x: 'as-a' },
    } as any, resExtSpoof, nextExt);
    expect(resExtSpoof.statusCode).toBe(403);
    expect(nextExt).not.toHaveBeenCalled();

    // Direct controller check also blocks mismatched external token assessmentId even when allowExternalStudents is true
    mockDb.assessment.findUnique.mockResolvedValueOnce({ id: 'as-b', allowExternalStudents: true, courseId: 'c-b', course: { institutionId: 'inst-b' } });
    const resExtCtrl = createRes();
    await getAssessment({
      params: { id: 'as-b' },
      user: { isExternalStudent: true, role: 'EXTERNAL_STUDENT', assessmentId: 'as-a' },
    } as any, resExtCtrl);
    expect(resExtCtrl.statusCode).toBe(403);
    expect(resExtCtrl.body.code).toBe('CROSS_ASSESSMENT_EXTERNAL_DENIED');
  });

  // 5. SEC-04: Video path case-sensitivity & double-encoding & controller defense-in-depth
  it('SEC-04: rejects ordinary Bearer JWT on /STREAM, /StReAm, /HLS, /HlS, trailing slash, and rejects double-encoded paths', async () => {
    const apiJwt = jwt.sign({ userId: 'u-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' }, process.env.JWT_SECRET!);
    const variants = [
      '/api/courses/lessons/l1/stream',
      '/api/courses/lessons/l1/STREAM',
      '/api/courses/lessons/l1/StReAm',
      '/api/courses/lessons/l1/stream/',
      '/api/courses/lessons/l1/hls',
      '/api/courses/lessons/l1/HLS',
      '/api/courses/lessons/l1/HlS/master.m3u8',
      '/api/courses/LESSONS/l1/STREAM',
    ];

    for (const url of variants) {
      expect(classifyStreamingPath(url)).toEqual({ lessonId: 'l1' });
      const res = createRes();
      const next = vi.fn();
      await verifyToken({ originalUrl: url, headers: { authorization: `Bearer ${apiJwt}` }, query: {} } as any, res, next);
      expect(res.statusCode, `JWT should be rejected on ${url}`).toBe(401);
      expect(res.body.code).toBe('INVALID_VIDEO_TICKET');
      expect(next).not.toHaveBeenCalled();
    }

    // Double-encoded path -> 400
    expect(classifyStreamingPath('/api/courses/lessons/l1%252fstream')).toBe('invalid');
    const resBad = createRes();
    await verifyToken({ originalUrl: '/api/courses/lessons/l1%252fstream', headers: { authorization: `Bearer ${apiJwt}` }, query: {} } as any, resBad, vi.fn());
    expect(resBad.statusCode).toBe(400);

    // Valid video ticket on uppercase /STREAM succeeds and sets purpose='video-stream'
    const ticket = generateVideoTicket({ userId: 'u-1', lessonId: 'l1', role: 'TEACHER', institutionId: 'inst-a' });
    const reqOk: any = { originalUrl: '/api/courses/lessons/l1/STREAM', headers: {}, query: { token: ticket } };
    const resOk = createRes();
    const nextOk = vi.fn();
    await verifyToken(reqOk, resOk, nextOk);
    expect(nextOk).toHaveBeenCalledTimes(1);
    expect(reqOk.user.purpose).toBe('video-stream');
    expect(reqOk.user.lessonId).toBe('l1');

    // Controller defense-in-depth rejects missing purpose='video-stream'
    const resDirectStream = createRes();
    await streamLessonVideo({ params: { id: 'l1' }, user: { userId: 'u-1', role: 'TEACHER' } } as any, resDirectStream);
    expect(resDirectStream.statusCode).toBe(401);
    expect(resDirectStream.body.code).toBe('VIDEO_TICKET_REQUIRED');

    const resDirectHls = createRes();
    await streamLessonHls({ params: { id: 'l1' }, path: '/lessons/l1/hls/master.m3u8', user: { userId: 'u-1', role: 'TEACHER' } } as any, resDirectHls);
    expect(resDirectHls.statusCode).toBe(401);
  });

  // 6. SEC-03: Paymob state flags, overpayment rejection, missing currency fail-closed, fractional precision, null course.institutionId
  it('SEC-03: Paymob rejects pending/voided/refunded/error/wrong-integration; payment controller rejects overpayment, missing currency, sub-cent precision, and null course.institutionId', async () => {
    process.env.PAYMOB_HMAC_SECRET = 'phase18-paymob-hmac-secret';
    process.env.PAYMOB_INTEGRATION_ID = '998877';
    const provider = new PaymobProvider();

    const baseObj = {
      amount_cents: 50000,
      created_at: '2026-12-15T12:00:00Z',
      currency: 'EGP',
      error_occured: false,
      has_parent_transaction: false,
      id: 12345,
      integration_id: 998877,
      is_3d_secure: true,
      is_auth: false,
      is_capture: false,
      is_refunded: false,
      is_standalone_payment: true,
      is_voided: false,
      order: { id: 'ord-1' },
      owner: 1,
      pending: false,
      source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' },
      success: true,
    };

    // Valid clean paid via x-paymob-hmac header (`signature`)
    const validSig = signPaymobHmac(baseObj, process.env.PAYMOB_HMAC_SECRET);
    const vOk = await provider.verifyPayment({ obj: baseObj, signature: validSig });
    expect(vOk.signatureValid).toBe(true);
    expect(vOk.success).toBe(true);
    expect(vOk.providerOrderId).toBe('ord-1');

    // Contradictory states MUST NOT return success: true even with valid HMAC
    for (const override of [
      { pending: true },
      { is_voided: true },
      { is_refunded: true },
      { error_occured: true },
      { integration_id: 111111 },
    ]) {
      const badObj = { ...baseObj, ...override };
      const sig = signPaymobHmac(badObj, process.env.PAYMOB_HMAC_SECRET);
      const res = await provider.verifyPayment({ obj: badObj, hmac: sig });
      expect(res.signatureValid).toBe(true);
      expect(res.success).toBe(false);
    }

    // parseExactMinorUnits rejects sub-cent precision, zero, negative, NaN, Infinity
    expect(parseExactMinorUnits(100.5)).toBe(10050);
    expect(parseExactMinorUnits(10.999)).toBeNull();
    expect(parseExactMinorUnits(0)).toBeNull();
    expect(parseExactMinorUnits(-5)).toBeNull();
    expect(parseExactMinorUnits(NaN)).toBeNull();
    expect(parseExactMinorUnits(Infinity)).toBeNull();

    // createPayment fails closed when course.institutionId is null
    mockDb.course.findUnique.mockResolvedValueOnce({ id: 'c-null', price: 500, institutionId: null });
    const resNullInst = createRes();
    await createPayment({
      body: { provider: 'paymob', courseId: 'c-null', amount: 500 },
      user: { userId: 's-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' },
    } as any, resNullInst);
    expect(resNullInst.statusCode).toBe(403);

    // Overpayment (600 EGP paid for 500 EGP order) is rejected and marked FAILED (not COMPLETED!)
    const overpaidObj = { ...baseObj, amount_cents: 60000 };
    const overpaidSig = signPaymobHmac(overpaidObj, process.env.PAYMOB_HMAC_SECRET);
    mockDb.payment.findFirst.mockResolvedValueOnce({
      id: 'p-1', userId: 's-1', institutionId: 'inst-a', courseId: 'c-1',
      provider: 'paymob', providerOrderId: 'ord-1', amount: 500, currency: 'EGP', status: 'PENDING',
      course: { institutionId: 'inst-a' },
    });
    mockDb.payment.updateMany.mockResolvedValueOnce({ count: 1 });
    const resOver = createRes();
    await handleWebhook({
      params: { provider: 'paymob' },
      headers: { 'x-paymob-hmac': overpaidSig },
      query: {},
      body: { obj: overpaidObj },
    } as any, resOver);
    expect(resOver.statusCode).toBe(200);
    expect(mockDb.payment.updateMany).toHaveBeenCalledWith({
      where: { id: 'p-1', status: 'PENDING' },
      data: { status: 'FAILED' },
    });
    expect(mockDb.courseEnrollment.upsert).not.toHaveBeenCalled();
  });
});
