import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    branch: { findFirst: vi.fn() },
    centerGroup: { findFirst: vi.fn() },
    notification: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock('../../../packages/database/src/index.js', () => ({ db: mockDb }));
vi.mock('@shared/utils', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    isSessionRevokedForUser: vi.fn().mockResolvedValue(false),
    revokeAllUserSessions: vi.fn().mockResolvedValue(Math.floor(Date.now() / 1000)),
    isValidAcademicProfile: vi.fn().mockReturnValue(true),
  };
});

import { verifyToken } from '../src/middlewares/auth.middleware.js';
import { createNotification } from '../src/controllers/notification.controller.js';
import { getUsers, updateUser } from '../src/controllers/user.controller.js';
import userRouter from '../src/routes/user.routes.js';
import { isSessionRevokedForUser, revokeAllUserSessions } from '@shared/utils';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined };
  res.status = vi.fn((code: number) => { res.statusCode = code; return res; });
  res.json = vi.fn((payload: any) => { res.body = payload; return res; });
  return res;
}

describe('SEC-04 / SEC-06 / SEC-07 / SEC-10: User Service Security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = 'test-user-jwt-secret-1234567890';
  });

  it('SEC-04: user-service verifyToken rejects video-stream tickets', async () => {
    const videoToken = jwt.sign({ userId: 'u1', lessonId: 'l1', purpose: 'video-stream', type: 'video-ticket' }, process.env.JWT_SECRET!);
    const res = makeRes();
    const next = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${videoToken}` } } as any, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('SEC-06: GET /profile runtime handler uses explicit safe select without password hash', async () => {
    mockDb.user.findUnique.mockResolvedValueOnce({
      id: 'u-prof',
      name: 'Safe User',
      email: 'safe@ox-verify.invalid',
      role: 'TEACHER',
      institutionId: 'inst-A',
    });
    const profileLayer = (userRouter as any).stack.find((l: any) => l.route?.path === '/profile');
    expect(profileLayer).toBeDefined();
    const handler = profileLayer.route.stack[profileLayer.route.stack.length - 1].handle;
    const res = makeRes();
    await handler({ user: { userId: 'u-prof' } } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.password).toBeUndefined();
    const callArg = mockDb.user.findUnique.mock.calls[0][0];
    expect(callArg.select).toBeDefined();
    expect(callArg.select.password).toBeUndefined();
  });

  it('SEC-10: user-service verifyToken rejects sessions revoked via Redis user revocation', async () => {
    vi.mocked(isSessionRevokedForUser).mockResolvedValueOnce(true);
    const tok = jwt.sign({ userId: 'u-revoked', role: 'TEACHER' }, process.env.JWT_SECRET!);
    const res = makeRes();
    const next = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${tok}` } } as any, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe('SESSION_REVOKED');
    expect(next).not.toHaveBeenCalled();
  });

  it('SEC-07: POST /api/notifications denies cross-institution recipient and allows same-institution Primary Manager', async () => {
    // Cross-institution recipient not found in inst-A
    mockDb.user.findFirst.mockResolvedValueOnce(null);
    const resCross = makeRes();
    await createNotification(
      {
        user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' },
        body: { recipientId: '00000000-0000-4000-8000-000000000002', title: 'Alert', message: 'Hi', type: 'INFO' },
      } as any,
      resCross
    );
    expect(resCross.statusCode).toBe(403);
    expect(mockDb.notification.create).not.toHaveBeenCalled();

    // Same-institution recipient allowed
    mockDb.user.findFirst.mockResolvedValueOnce({ id: '00000000-0000-4000-8000-000000000001' });
    mockDb.notification.create.mockResolvedValueOnce({ id: 'notif-1', userId: '00000000-0000-4000-8000-000000000001' });
    const resOk = makeRes();
    await createNotification(
      {
        user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' },
        body: { recipientId: '00000000-0000-4000-8000-000000000001', title: 'Alert', message: 'Hi', type: 'INFO' },
      } as any,
      resOk
    );
    expect(resOk.statusCode).toBe(201);
  });

  it('SEC-07: GET /api/users restricts TEACHER to self + own students (never whole institution)', async () => {
    mockDb.user.findMany.mockResolvedValueOnce([]);
    mockDb.user.count.mockResolvedValueOnce(0);
    const res = makeRes();
    await getUsers(
      {
        query: {},
        user: { userId: 'teacher-1', role: 'TEACHER', institutionId: 'inst-A' },
        tenantContext: { institutionId: 'inst-A' },
      } as any,
      res
    );
    expect(res.statusCode).toBe(200);
    const whereArg = mockDb.user.findMany.mock.calls[0][0].where;
    expect(whereArg.institutionId).toBe('inst-A');
    expect(Array.isArray(whereArg.OR)).toBe(true);
    expect(whereArg.OR).toEqual(
      expect.arrayContaining([
        { id: 'teacher-1' },
        expect.objectContaining({ enrollments: expect.anything() }),
        expect.objectContaining({ studentTeacherLinks: expect.anything() }),
      ])
    );
  });

  it('SEC-10: updateUser self-service password change rejects missing or wrong currentPassword', async () => {
    const existingHash = await bcrypt.hash('OldPass123!', 10);
    mockDb.user.findUnique.mockResolvedValue({
      id: 'u-self',
      email: 'self@ox-verify.invalid',
      password: existingHash,
      role: 'TEACHER',
      institutionId: 'inst-A',
      branchId: 'br-A',
    });
    mockDb.$transaction.mockImplementation(async (fn: any) => fn({ user: mockDb.user, centerGroup: mockDb.centerGroup }));

    // Missing currentPassword -> 400
    const resMissing = makeRes();
    await updateUser(
      {
        params: { id: 'u-self' },
        user: { userId: 'u-self', role: 'TEACHER', institutionId: 'inst-A', isPrimaryManager: false },
        body: { password: 'NewPassword123!' },
      } as any,
      resMissing
    );
    expect(resMissing.statusCode).toBe(400);

    // Wrong currentPassword -> 403
    const resWrong = makeRes();
    await updateUser(
      {
        params: { id: 'u-self' },
        user: { userId: 'u-self', role: 'TEACHER', institutionId: 'inst-A', isPrimaryManager: false },
        body: { password: 'NewPassword123!', currentPassword: 'WrongPassword!' },
      } as any,
      resWrong
    );
    expect(resWrong.statusCode).toBe(403);

    // Phase 1.5 SEC-07: Cross-institution centerGroupId assignment rejected (403)
    mockDb.centerGroup.findFirst.mockResolvedValueOnce(null);
    const resCrossGroup = makeRes();
    await updateUser(
      {
        params: { id: 'u-self' },
        user: { userId: 'pm-A', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' },
        body: { centerGroupId: '00000000-0000-4000-8000-000000000099' },
      } as any,
      resCrossGroup
    );
    expect(resCrossGroup.statusCode).toBe(403);

    // Phase 1.6 Finding F (SEC-10): Valid self-service password change & PM parentPassword update revoke target sessions
    mockDb.user.update.mockResolvedValueOnce({ id: 'u-self', parentId: 'p-1', email: 'self@ox-verify.invalid', role: 'TEACHER', institutionId: 'inst-A' });
    const resOkSelf = makeRes();
    await updateUser(
      {
        params: { id: 'u-self' },
        user: { userId: 'u-self', role: 'TEACHER', institutionId: 'inst-A', isPrimaryManager: false },
        body: { password: 'NewPassword123!', currentPassword: 'OldPass123!' },
      } as any,
      resOkSelf
    );
    expect(resOkSelf.statusCode).toBe(200);
    expect(revokeAllUserSessions).toHaveBeenCalledWith('u-self');
  });
});
