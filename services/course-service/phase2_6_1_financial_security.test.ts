import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';

const mockUserFindUnique = vi.fn();
const mockCourseFindUnique = vi.fn();
const mockCourseCreate = vi.fn();
const mockCourseUpdate = vi.fn();
const mockCourseEnrollmentFindFirst = vi.fn();
const mockCourseEnrollmentFindMany = vi.fn();
const mockCourseEnrollmentCreate = vi.fn();
const mockCourseEnrollmentDeleteMany = vi.fn();
const mockPaymentFindMany = vi.fn();
const mockPaymentFindFirst = vi.fn();
const mockPaymentUpdateMany = vi.fn();
const mockStudentTeacherFindUnique = vi.fn();
const mockStudentTeacherFindMany = vi.fn();
const mockExamFindUnique = vi.fn();
const mockExamAttemptFindFirst = vi.fn();
const mockVerifyAuthoritativeAccountState = vi.fn();
const mockVerifyProviderWebhook = vi.fn();

const mockTx: any = {
  $executeRaw: vi.fn().mockResolvedValue(1),
  payment: {
    findFirst: (...args: any[]) => mockPaymentFindFirst(...args),
    updateMany: (...args: any[]) => mockPaymentUpdateMany(...args),
  },
  courseEnrollment: {
    deleteMany: (...args: any[]) => mockCourseEnrollmentDeleteMany(...args),
    upsert: vi.fn(),
  },
};

vi.mock('../../packages/database/src/index.js', () => ({
  db: {
    $transaction: vi.fn(async (fn: any) => fn(mockTx)),
    user: { findUnique: (...args: any[]) => mockUserFindUnique(...args) },
    course: {
      findUnique: (...args: any[]) => mockCourseFindUnique(...args),
      create: (...args: any[]) => mockCourseCreate(...args),
      update: (...args: any[]) => mockCourseUpdate(...args),
    },
    courseEnrollment: {
      findFirst: (...args: any[]) => mockCourseEnrollmentFindFirst(...args),
      findMany: (...args: any[]) => mockCourseEnrollmentFindMany(...args),
      create: (...args: any[]) => mockCourseEnrollmentCreate(...args),
      deleteMany: (...args: any[]) => mockCourseEnrollmentDeleteMany(...args),
    },
    payment: {
      findMany: (...args: any[]) => mockPaymentFindMany(...args),
      findFirst: (...args: any[]) => mockPaymentFindFirst(...args),
      updateMany: (...args: any[]) => mockPaymentUpdateMany(...args),
    },
    studentTeacher: {
      findUnique: (...args: any[]) => mockStudentTeacherFindUnique(...args),
      findMany: (...args: any[]) => mockStudentTeacherFindMany(...args),
    },
    exam: { findUnique: (...args: any[]) => mockExamFindUnique(...args) },
    examAttempt: { findFirst: (...args: any[]) => mockExamAttemptFindFirst(...args) },
    branch: { findFirst: vi.fn().mockResolvedValue({ id: 'br-1', institutionId: 'inst-1' }) },
  },
}));

vi.mock('@smartmath/database', () => ({
  verifyAuthoritativeAccountState: (...args: any[]) => mockVerifyAuthoritativeAccountState(...args),
}));

vi.mock('@shared/utils', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    isSessionRevokedForUser: vi.fn().mockResolvedValue(false),
    isTokenBlocklisted: vi.fn().mockResolvedValue(false),
  };
});

vi.mock('./src/services/payment/index.js', () => ({
  getPaymentProvider: () => ({
    verifyPayment: (...args: any[]) => mockVerifyProviderWebhook(...args),
  }),
  getAvailableProviders: () => ['paymob', 'fawry'],
}));

import { resolveAuthoritativeFinancialAccess } from '@shared/utils';
import { isTeacherScopedStudentAccessAllowed } from './src/utils/enrollment.js';
import { socketAuthMiddleware, recheckSocketFinancialAccess } from './src/socketAuth.js';
import { createCourse, updateCourse, enrollCourse } from './src/controllers/course.controller.js';
import { syncAttempt, reportViolation } from './src/controllers/exam.controller.js';
import { handleWebhook } from './src/controllers/payment.controller.js';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(c: number) {
      this.statusCode = c;
      return this;
    },
    json(p: any) {
      this.body = p;
      return this;
    },
  };
  return res;
}

describe('Phase 2.6.1 — Course, Socket, Refund, Pricing & Exam Financial Security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = 'phase261-test-jwt-secret';
  });

  it('POLICY 01 / C-1: enforces LOCKED > RESTRICTED > GRACE_PERIOD > ACTIVE across all states (fail-closed)', () => {
    // LOCKED user + ACTIVE StudentTeacher -> DENIED (LOCKED)
    const r1 = resolveAuthoritativeFinancialAccess('CENTER_STUDENT', 'LOCKED', { status: 'ACTIVE', accessStatus: 'ACTIVE' });
    expect(r1).toMatchObject({ allowed: false, effectiveStatus: 'LOCKED' });
    expect(isTeacherScopedStudentAccessAllowed('CENTER_STUDENT', 'LOCKED', { status: 'ACTIVE', accessStatus: 'ACTIVE' })).toBe(false);

    // RESTRICTED user + ACTIVE StudentTeacher -> DENIED (RESTRICTED)
    const r2 = resolveAuthoritativeFinancialAccess('CENTER_STUDENT', 'RESTRICTED', { status: 'ACTIVE', accessStatus: 'ACTIVE' });
    expect(r2).toMatchObject({ allowed: false, effectiveStatus: 'RESTRICTED' });
    expect(isTeacherScopedStudentAccessAllowed('CENTER_STUDENT', 'RESTRICTED', { status: 'ACTIVE', accessStatus: 'ACTIVE' })).toBe(false);

    // GRACE_PERIOD user + ACTIVE StudentTeacher -> ALLOWED (GRACE_PERIOD)
    const r3 = resolveAuthoritativeFinancialAccess('CENTER_STUDENT', 'GRACE_PERIOD', { status: 'ACTIVE', accessStatus: 'ACTIVE' });
    expect(r3).toMatchObject({ allowed: true, effectiveStatus: 'GRACE_PERIOD' });

    // ACTIVE user + suspended StudentTeacher -> DENIED (LOCKED)
    const r4 = resolveAuthoritativeFinancialAccess('CENTER_STUDENT', 'ACTIVE', { status: 'SUSPENDED', accessStatus: 'ACTIVE' });
    expect(r4).toMatchObject({ allowed: false, effectiveStatus: 'LOCKED' });

    // Missing or invalid access status -> DENIED (fail closed)
    expect(resolveAuthoritativeFinancialAccess('CENTER_STUDENT', null, null).allowed).toBe(false);
    expect(resolveAuthoritativeFinancialAccess('ONLINE_STUDENT', 'INVALID_STATE', null).allowed).toBe(false);

    // Explicit non-expired manager exception on LOCKED StudentTeacher with ACTIVE user -> ALLOWED
    const future = new Date(Date.now() + 86400_000).toISOString();
    expect(
      resolveAuthoritativeFinancialAccess('CENTER_STUDENT', 'ACTIVE', {
        status: 'ACTIVE',
        accessStatus: 'LOCKED',
        exceptionActiveUntil: future,
      }).allowed
    ).toBe(true);
  });

  it('C-3: Socket.IO rejects LOCKED/RESTRICTED students (even with ACTIVE StudentTeacher) and disconnects newly restricted sockets', async () => {
    const token = jwt.sign({ userId: 'stu-1', role: 'CENTER_STUDENT' }, process.env.JWT_SECRET!);

    // 1. RESTRICTED user with ACTIVE StudentTeacher -> rejected at handshake
    mockVerifyAuthoritativeAccountState.mockResolvedValueOnce({
      success: true,
      user: { id: 'stu-1', role: 'CENTER_STUDENT', email: 's@test.local', institutionId: 'inst-1', financialAccessStatus: 'RESTRICTED', mustChangePassword: false },
    });
    mockStudentTeacherFindMany.mockResolvedValueOnce([{ teacherId: 't-1', status: 'ACTIVE', accessStatus: 'ACTIVE' }]);

    const joinedRooms: string[] = [];
    const socketRestricted: any = { handshake: { auth: { token } }, data: {}, join: (r: string) => joinedRooms.push(r), disconnect: vi.fn() };
    const nextRestricted = vi.fn();
    await socketAuthMiddleware(socketRestricted, nextRestricted);
    expect(nextRestricted).toHaveBeenCalledWith(expect.any(Error));
    expect(joinedRooms.filter((r) => r.startsWith('course:'))).toHaveLength(0);

    // 2. ACTIVE user -> allowed & joins enrolled course room
    mockVerifyAuthoritativeAccountState.mockResolvedValueOnce({
      success: true,
      user: { id: 'stu-1', role: 'CENTER_STUDENT', email: 's@test.local', institutionId: 'inst-1', financialAccessStatus: 'ACTIVE', mustChangePassword: false },
    });
    mockStudentTeacherFindMany.mockResolvedValueOnce([{ teacherId: 't-1', status: 'ACTIVE', accessStatus: 'ACTIVE' }]);
    mockCourseEnrollmentFindMany.mockResolvedValueOnce([{ courseId: 'course-1', course: { teacherId: 't-1' } }]);

    const activeRooms: string[] = [];
    const socketActive: any = { handshake: { auth: { token } }, data: {}, join: (r: string) => activeRooms.push(r), disconnect: vi.fn() };
    const nextActive = vi.fn();
    await socketAuthMiddleware(socketActive, nextActive);
    expect(nextActive).toHaveBeenCalledWith();
    expect(activeRooms).toContain('course:course-1');

    // 3. Account becomes LOCKED after connection -> recheckSocketFinancialAccess disconnects socket
    mockVerifyAuthoritativeAccountState.mockResolvedValueOnce({
      success: true,
      user: { id: 'stu-1', role: 'CENTER_STUDENT', financialAccessStatus: 'LOCKED' },
    });
    mockStudentTeacherFindMany.mockResolvedValueOnce([{ status: 'ACTIVE', accessStatus: 'ACTIVE' }]);
    const stillAllowed = await recheckSocketFinancialAccess(socketActive);
    expect(stillAllowed).toBe(false);
    expect(socketActive.disconnect).toHaveBeenCalledWith(true);
  });

  it('C-4 / POLICY 07: verified refund/void/chargeback revokes ONLY affected course enrollment idempotently', async () => {
    // 1. Invalid webhook signature -> 400 fail-closed
    mockVerifyProviderWebhook.mockResolvedValueOnce({ signatureValid: false, success: false });
    const badSigRes = makeRes();
    await handleWebhook({ params: { provider: 'paymob' }, headers: {}, body: {}, query: {} } as any, badSigRes);
    expect(badSigRes.statusCode).toBe(400);

    // 2. Verified REFUNDED -> marks REFUNDED and deletes ONLY (stu-1, course-paid-1)
    mockVerifyProviderWebhook.mockResolvedValueOnce({
      signatureValid: true,
      success: false,
      paymentState: 'REFUNDED',
      providerOrderId: 'ord-refund-1',
    });
    mockPaymentFindFirst.mockResolvedValueOnce({
      id: 'pay-1',
      provider: 'paymob',
      status: 'COMPLETED',
      userId: 'stu-1',
      courseId: 'course-paid-1',
    });
    mockPaymentUpdateMany.mockResolvedValueOnce({ count: 1 });
    mockCourseEnrollmentDeleteMany.mockResolvedValueOnce({ count: 1 });

    const refundRes = makeRes();
    await handleWebhook({ params: { provider: 'paymob' }, headers: {}, body: {}, query: {} } as any, refundRes);
    expect(refundRes.statusCode).toBe(200);
    expect(mockPaymentUpdateMany).toHaveBeenCalledWith({
      where: { id: 'pay-1', status: { in: ['COMPLETED', 'PROCESSING', 'PENDING'] } },
      data: { status: 'REFUNDED' },
    });
    expect(mockCourseEnrollmentDeleteMany).toHaveBeenCalledWith({
      where: { studentId: 'stu-1', courseId: 'course-paid-1' },
    });

    // 3. Replayed REFUNDED webhook -> idempotent no-op
    mockVerifyProviderWebhook.mockResolvedValueOnce({
      signatureValid: true,
      success: false,
      paymentState: 'REFUNDED',
      providerOrderId: 'ord-refund-1',
    });
    mockPaymentFindFirst.mockResolvedValueOnce({
      id: 'pay-1',
      provider: 'paymob',
      status: 'REFUNDED',
      userId: 'stu-1',
      courseId: 'course-paid-1',
    });
    const replayRes = makeRes();
    await handleWebhook({ params: { provider: 'paymob' }, headers: {}, body: {}, query: {} } as any, replayRes);
    expect(replayRes.statusCode).toBe(200);
    expect(mockCourseEnrollmentDeleteMany).toHaveBeenCalledTimes(1);
  });

  it('POLICY 08: blocks Teachers from setting/changing/zeroing course price; allows Primary Manager', async () => {
    // Teacher setting price on createCourse -> 403
    const createTeacherRes = makeRes();
    await createCourse(
      {
        body: { title: 'Algebra 101', price: 0 },
        user: { userId: 't-1', role: 'TEACHER', institutionId: 'inst-1' },
      } as any,
      createTeacherRes
    );
    expect(createTeacherRes.statusCode).toBe(403);
    expect(createTeacherRes.body?.code).toBe('COURSE_PRICING_PRIMARY_MANAGER_ONLY');

    // Teacher changing price on updateCourse -> 403
    mockCourseFindUnique.mockResolvedValueOnce({ id: 'c-1', teacherId: 't-1', institutionId: 'inst-1', price: 250 });
    const updateTeacherRes = makeRes();
    await updateCourse(
      {
        params: { id: 'c-1' },
        body: { price: 0 },
        user: { userId: 't-1', role: 'TEACHER', institutionId: 'inst-1' },
      } as any,
      updateTeacherRes
    );
    expect(updateTeacherRes.statusCode).toBe(403);
    expect(updateTeacherRes.body?.code).toBe('COURSE_PRICING_PRIMARY_MANAGER_ONLY');

    // Primary Manager setting price to 0 -> 200
    mockCourseFindUnique.mockResolvedValueOnce({ id: 'c-1', teacherId: 't-1', institutionId: 'inst-1', price: 250 });
    mockCourseUpdate.mockResolvedValueOnce({ id: 'c-1', price: 0 });
    const updatePmRes = makeRes();
    await updateCourse(
      {
        params: { id: 'c-1' },
        body: { price: 0 },
        user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
      } as any,
      updatePmRes
    );
    expect(updatePmRes.statusCode).toBe(200);
    expect(updatePmRes.body?.price).toBe(0);
  });

  it('H-4: enforces enrollment on exam sync/violation and verifies full payment amount & financial access on enrollCourse', async () => {
    // 1. Unenrolled student syncAttempt -> 403
    mockExamFindUnique.mockResolvedValueOnce({ id: 'ex-1', courseId: 'c-1' });
    mockUserFindUnique.mockResolvedValueOnce({ id: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1', financialAccessStatus: 'ACTIVE', deletedAt: null });
    mockCourseFindUnique.mockResolvedValueOnce({ id: 'c-1', teacherId: 't-1', institutionId: 'inst-1', status: 'PUBLISHED' });
    mockStudentTeacherFindUnique.mockResolvedValueOnce(null);
    mockCourseEnrollmentFindFirst.mockResolvedValueOnce(null);

    const syncRes = makeRes();
    await syncAttempt({ params: { id: 'ex-1' }, body: { answers: [] }, user: { userId: 'stu-1', role: 'ONLINE_STUDENT' } } as any, syncRes);
    expect(syncRes.statusCode).toBe(403);

    // 2. Unenrolled student reportViolation -> 403
    mockExamFindUnique.mockResolvedValueOnce({ id: 'ex-1', courseId: 'c-1' });
    mockUserFindUnique.mockResolvedValueOnce({ id: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1', financialAccessStatus: 'ACTIVE', deletedAt: null });
    mockCourseFindUnique.mockResolvedValueOnce({ id: 'c-1', teacherId: 't-1', institutionId: 'inst-1', status: 'PUBLISHED' });
    mockStudentTeacherFindUnique.mockResolvedValueOnce(null);
    mockCourseEnrollmentFindFirst.mockResolvedValueOnce(null);

    const violRes = makeRes();
    await reportViolation({ params: { id: 'ex-1' }, body: { type: 'TAB_SWITCH' }, user: { userId: 'stu-1', role: 'ONLINE_STUDENT' } } as any, violRes);
    expect(violRes.statusCode).toBe(403);

    // 3. Underpaid COMPLETED payment (amount=50 < course.price=200) -> 402 PAYMENT_REQUIRED
    mockUserFindUnique.mockResolvedValueOnce({ id: 'stu-1', role: 'ONLINE_STUDENT', financialAccessStatus: 'ACTIVE' });
    mockCourseFindUnique.mockResolvedValueOnce({ id: 'c-paid', status: 'PUBLISHED', deletedAt: null, institutionId: 'inst-1', teacherId: 't-1', price: 200 });
    mockCourseEnrollmentFindFirst.mockResolvedValueOnce(null);
    mockStudentTeacherFindUnique.mockResolvedValueOnce(null);
    mockPaymentFindMany.mockResolvedValueOnce([{ id: 'p-under', amount: 50 }]);

    const underpaidRes = makeRes();
    await enrollCourse(
      { params: { id: 'c-paid' }, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1' } } as any,
      underpaidRes
    );
    expect(underpaidRes.statusCode).toBe(402);

    // 4. Valid free course enrollment for ACTIVE student -> 201
    mockUserFindUnique.mockResolvedValueOnce({ id: 'stu-1', role: 'ONLINE_STUDENT', financialAccessStatus: 'ACTIVE' });
    mockCourseFindUnique.mockResolvedValueOnce({ id: 'c-free', status: 'PUBLISHED', deletedAt: null, institutionId: 'inst-1', teacherId: 't-1', price: 0 });
    mockCourseEnrollmentFindFirst.mockResolvedValueOnce(null);
    mockStudentTeacherFindUnique.mockResolvedValueOnce(null);
    mockCourseEnrollmentCreate.mockResolvedValueOnce({ id: 'enr-1', courseId: 'c-free', studentId: 'stu-1' });

    const freeRes = makeRes();
    await enrollCourse(
      { params: { id: 'c-free' }, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1' } } as any,
      freeRes
    );
    expect(freeRes.statusCode).toBe(201);
  });
});
