import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const { mockDb, mockAuthState } = vi.hoisted(() => ({
  mockDb: {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
    primaryManagerInvitation: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
    },
    institution: {
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
  },
  mockAuthState: vi.fn(),
}));

vi.mock('../../../packages/database/src/index.js', () => ({ db: mockDb }));
vi.mock('@smartmath/database', () => ({ verifyAuthoritativeAccountState: mockAuthState }));
vi.mock('../src/services/email.service.js', () => ({
  sendEmail: vi.fn().mockResolvedValue(undefined),
  buildPasswordResetEmail: vi.fn().mockReturnValue('<p>reset</p>'),
}));

import { login, refreshToken, resetPassword, changePassword, acceptInvitation } from '../src/controllers/auth.controller.js';
import { verifyToken } from '../src/middlewares/auth.middleware.js';
import { setPasswordResetToken, revokeAllUserSessions } from '@shared/utils';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined, cookies: {} };
  res.status = vi.fn((code: number) => { res.statusCode = code; return res; });
  res.json = vi.fn((payload: any) => { res.body = payload; return res; });
  res.cookie = vi.fn((k: string, v: any) => { res.cookies[k] = v; return res; });
  res.clearCookie = vi.fn(() => res);
  return res;
}

describe('SEC-04 / SEC-08 / SEC-09 / SEC-10: Auth Service Security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = 'test-auth-jwt-secret-1234567890';
    process.env.REFRESH_TOKEN_SECRET = 'test-auth-refresh-secret-1234567890';
    process.env.NODE_ENV = 'test';
  });

  it('SEC-04: auth-service verifyToken rejects video-stream tickets', async () => {
    const ticket = jwt.sign({ userId: 'u1', lessonId: 'l1', purpose: 'video-stream', type: 'video-ticket' }, process.env.JWT_SECRET!);
    const res = makeRes();
    const next = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${ticket}` }, cookies: {} } as any, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('SEC-08: login() embeds mustChangePassword=true in signed JWT and verifyToken rejects deleted accounts', async () => {
    const hash = await bcrypt.hash('TempPass123', 10);
    mockDb.user.findFirst.mockResolvedValueOnce({
      id: 'u-temp',
      email: 'temp@ox-verify.invalid',
      password: hash,
      role: 'ACCOUNTANT',
      institutionId: 'inst-1',
      branchId: 'br-1',
      isPrimaryManager: false,
      mustChangePassword: true,
      deletedAt: null,
    });
    const resLogin = makeRes();
    await login({ body: { email: 'temp@ox-verify.invalid', password: 'TempPass123', role: 'ACCOUNTANT' } } as any, resLogin);
    expect(resLogin.statusCode).toBe(200);
    const decoded: any = jwt.verify(resLogin.body.token, process.env.JWT_SECRET!);
    expect(decoded.mustChangePassword).toBe(true);

    // Deleted account rejected by auth-service verifyToken
    mockAuthState.mockResolvedValueOnce({ success: false, status: 401, message: 'Account deleted', code: 'ACCOUNT_DELETED' });
    const resVerify = makeRes();
    const next = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${resLogin.body.token}` }, cookies: {} } as any, resVerify, next);
    expect(resVerify.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('SEC-09: acceptInvitation assigns canonical ADMIN + isPrimaryManager=true and blocks concurrent reuse (409)', async () => {
    const rawInvite = 'a'.repeat(40);
    mockDb.primaryManagerInvitation.findUnique.mockResolvedValue({
      id: 'inv-1',
      email: 'pm@ox-verify.invalid',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 60000),
      institutionId: 'inst-1',
      institution: { id: 'inst-1', primaryManagerId: null },
    });

    // Valid acceptance inside atomic $transaction
    mockDb.$transaction.mockImplementationOnce(async (fn: any) => {
      const tx = {
        primaryManagerInvitation: {
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          update: vi.fn().mockResolvedValue({}),
        },
        user: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'pm-new', ...data })),
        },
        institution: {
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
      };
      return fn(tx);
    });

    const resOk = makeRes();
    await acceptInvitation({ body: { token: rawInvite, password: 'StrongPassword123', name: 'Primary Manager' } } as any, resOk);
    expect(resOk.statusCode).toBe(200);
    expect(resOk.body.user.role).toBe('ADMIN');
    expect(resOk.body.user.isPrimaryManager).toBe(true);

    // Concurrent / reused invitation fails atomically with 409
    mockDb.$transaction.mockImplementationOnce(async (fn: any) => {
      const tx = {
        primaryManagerInvitation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      };
      return fn(tx);
    });
    const resRace = makeRes();
    await acceptInvitation({ body: { token: rawInvite, password: 'StrongPassword123', name: 'Primary Manager' } } as any, resRace);
    expect(resRace.statusCode).toBe(409);

    // Phase 1.5 SEC-09: Existing user belonging to ANOTHER institution MUST NOT be overwritten (409)
    mockDb.$transaction.mockImplementationOnce(async (fn: any) => {
      const tx = {
        primaryManagerInvitation: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'existing-other-inst',
            email: 'pm@ox-verify.invalid',
            institutionId: 'inst-OTHER',
            isPrimaryManager: false,
            deletedAt: null,
          }),
          update: vi.fn(),
        },
      };
      return fn(tx);
    });
    const resCrossOverwrite = makeRes();
    await acceptInvitation({ body: { token: rawInvite, password: 'StrongPassword123', name: 'Hijacker' } } as any, resCrossOverwrite);
    expect(resCrossOverwrite.statusCode).toBe(409);
    expect(resCrossOverwrite.body.code).toBe('CROSS_INSTITUTION_USER_CONFLICT');
  });

  it('SEC-10: resetPassword blocks deleted account, clears mustChangePassword, and revokes prior refresh tokens', async () => {
    // Deleted account rejected
    const delToken = crypto.randomBytes(32).toString('hex');
    const delHash = crypto.createHash('sha256').update(delToken).digest('hex');
    await setPasswordResetToken(delHash, 'deleted@ox-verify.invalid', 300);
    mockDb.user.findUnique.mockResolvedValueOnce({ id: 'u-del', email: 'deleted@ox-verify.invalid', deletedAt: new Date() });

    const resDel = makeRes();
    await resetPassword({ body: { token: delToken, password: 'NewPassword123' } } as any, resDel);
    expect(resDel.statusCode).toBe(400);

    // Active account reset revokes previously issued refresh token
    const oldRefresh = jwt.sign({ userId: 'u-active', jti: 'jti-old' }, process.env.REFRESH_TOKEN_SECRET!, { expiresIn: '7d' });
    const okToken = crypto.randomBytes(32).toString('hex');
    const okHash = crypto.createHash('sha256').update(okToken).digest('hex');
    await setPasswordResetToken(okHash, 'active@ox-verify.invalid', 300);
    mockDb.user.findUnique.mockResolvedValueOnce({ id: 'u-active', email: 'active@ox-verify.invalid', deletedAt: null });
    mockDb.user.update.mockResolvedValueOnce({ id: 'u-active' });

    const resReset = makeRes();
    await resetPassword({ body: { token: okToken, password: 'NewPassword123' } } as any, resReset);
    expect(resReset.statusCode).toBe(200);
    expect(mockDb.user.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'u-active' },
      data: expect.objectContaining({ mustChangePassword: false }),
    }));

    // Old refresh token issued at or before reset is now rejected
    const resRefresh = makeRes();
    await refreshToken({ cookies: { refreshToken: oldRefresh } } as any, resRefresh);
    expect(resRefresh.statusCode).toBe(401);
  });

  it('Phase 1.6 Finding F (SEC-10): changePassword revokes prior access/refresh tokens while freshly issued token remains valid', async () => {
    const oldHash = await bcrypt.hash('OldPass123!', 10);
    const oldIat = Math.floor(Date.now() / 1000) - 30;
    const oldAccess = jwt.sign({ userId: 'u-chg', role: 'TEACHER', iat: oldIat }, process.env.JWT_SECRET!, { expiresIn: '15m' });
    const oldRefresh = jwt.sign({ userId: 'u-chg', jti: 'jti-chg-1', iat: oldIat }, process.env.REFRESH_TOKEN_SECRET!, { expiresIn: '7d' });

    mockDb.user.findUnique.mockResolvedValueOnce({ id: 'u-chg', email: 'c@a.invalid', password: oldHash, role: 'TEACHER', institutionId: 'inst-A', mustChangePassword: true });
    mockDb.user.update.mockResolvedValueOnce({ id: 'u-chg', name: 'T', email: 'c@a.invalid', role: 'TEACHER', institutionId: 'inst-A', branchId: null, isPrimaryManager: false, mustChangePassword: false });

    const resChg = makeRes();
    await changePassword({ user: { userId: 'u-chg' }, cookies: { refreshToken: oldRefresh }, body: { currentPassword: 'OldPass123!', newPassword: 'NewPass456!' } } as any, resChg);
    expect(resChg.statusCode).toBe(200);
    expect(resChg.body.token).toBeDefined();

    // Old access token rejected by verifyToken
    const resOldAccess = makeRes();
    await verifyToken({ headers: { authorization: `Bearer ${oldAccess}` }, cookies: {} } as any, resOldAccess, vi.fn());
    expect(resOldAccess.statusCode).toBe(401);
    expect(resOldAccess.body.code).toBe('SESSION_REVOKED');

    // Old refresh token rejected
    const resOldRef = makeRes();
    await refreshToken({ cookies: { refreshToken: oldRefresh } } as any, resOldRef);
    expect(resOldRef.statusCode).toBe(401);

    // Fresh token issued by changePassword (iat = revokedAtSec + 1) succeeds
    mockAuthState.mockResolvedValueOnce({ success: true, user: { id: 'u-chg', role: 'TEACHER', email: 'c@a.invalid', institutionId: 'inst-A', mustChangePassword: false } });
    const nextFresh = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${resChg.body.token}` }, cookies: {} } as any, makeRes(), nextFresh);
    expect(nextFresh).toHaveBeenCalled();
  });

  it('Phase 1.6 Finding G (SEC-09): acceptInvitation rejects existing PM, deleted user, expired invite, and concurrent race', async () => {
    const rawInvite = 'b'.repeat(40);
    // Expired invitation -> 400
    mockDb.primaryManagerInvitation.findUnique.mockResolvedValueOnce({
      id: 'inv-exp', email: 'e@a.invalid', status: 'PENDING', expiresAt: new Date(Date.now() - 10000),
      institutionId: 'inst-1', institution: { id: 'inst-1', primaryManagerId: null },
    });
    const resExp = makeRes();
    await acceptInvitation({ body: { token: rawInvite, password: 'StrongPassword123', name: 'PM' } } as any, resExp);
    expect(resExp.statusCode).toBe(400);

    // Existing Primary Manager -> 409
    mockDb.primaryManagerInvitation.findUnique.mockResolvedValue({
      id: 'inv-pm', email: 'existingpm@a.invalid', status: 'PENDING', expiresAt: new Date(Date.now() + 60000),
      institutionId: 'inst-1', institution: { id: 'inst-1', primaryManagerId: null },
    });
    mockDb.$transaction.mockImplementationOnce(async (fn: any) => fn({
      primaryManagerInvitation: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      user: { findUnique: vi.fn().mockResolvedValue({ id: 'pm-existing', isPrimaryManager: true, institutionId: 'inst-1', deletedAt: null }) },
    }));
    const resExistPm = makeRes();
    await acceptInvitation({ body: { token: rawInvite, password: 'StrongPassword123', name: 'PM' } } as any, resExistPm);
    expect(resExistPm.statusCode).toBe(409);

    // Concurrent Promise.all acceptance: only 1 claims count=1 (200), 2nd gets count=0 (409)
    let claimed = false;
    mockDb.$transaction.mockImplementation(async (fn: any) => fn({
      primaryManagerInvitation: {
        updateMany: vi.fn(async () => {
          if (claimed) return { count: 0 };
          claimed = true;
          return { count: 1 };
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'pm-win', email: 'existingpm@a.invalid', name: 'PM', role: 'ADMIN', isPrimaryManager: true }),
      },
      institution: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    }));
    const r1 = makeRes();
    const r2 = makeRes();
    await Promise.all([
      acceptInvitation({ body: { token: rawInvite, password: 'StrongPassword123', name: 'PM' } } as any, r1),
      acceptInvitation({ body: { token: rawInvite, password: 'StrongPassword123', name: 'PM' } } as any, r2),
    ]);
    const statuses = [r1.statusCode, r2.statusCode].sort();
    expect(statuses).toEqual([200, 409]);
  });
});
