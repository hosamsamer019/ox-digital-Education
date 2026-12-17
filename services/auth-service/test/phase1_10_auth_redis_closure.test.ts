import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    user: { findUnique: vi.fn(), update: vi.fn() },
  } as any,
}));

vi.mock('../../../packages/database/src/index.js', () => ({ db: mockDb }));
vi.mock('../src/services/email.service.js', () => ({
  sendEmail: vi.fn(),
  buildPasswordResetEmail: vi.fn(() => ''),
}));

import { logout, refreshToken, changePassword } from '../src/controllers/auth.controller.js';
import {
  __setRedisClientForTesting,
  revokeAllUserSessions,
  isSessionRevokedForUser,
} from '@shared/utils';

function createRes() {
  const res: any = {
    statusCode: 200,
    body: undefined as any,
    cookies: {} as Record<string, any>,
    clearedCookies: [] as string[],
    status(c: number) { this.statusCode = c; return this; },
    json(p: any) { this.body = p; return this; },
    cookie(name: string, val: any) { this.cookies[name] = val; return this; },
    clearCookie(name: string) { this.clearedCookies.push(name); return this; },
  };
  return res;
}

function makeFakeRedis() {
  const store = new Map<string, string>();
  const client: any = {
    isReady: true,
    store,
    set: vi.fn(async (k: string, v: string, opts?: any) => {
      if (opts?.NX && store.has(k)) return null;
      store.set(k, v);
      return 'OK';
    }),
    setEx: vi.fn(async (k: string, _ttl: number, v: string) => {
      store.set(k, v);
      return 'OK';
    }),
    get: vi.fn(async (k: string) => store.get(k) ?? null),
    del: vi.fn(async (k: string) => { store.delete(k); return 1; }),
  };
  return client;
}

describe('Phase 1.10 (SEC-10): Auth Logout, Atomic Refresh Rotation & Redis Recovery', () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origRedisUrl = process.env.REDIS_URL;
  const origDisableRedis = process.env.DISABLE_REDIS;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'phase110-auth-jwt-secret-key-at-least-32-chars';
    process.env.REFRESH_TOKEN_SECRET = 'phase110-auth-refresh-secret-at-least-32-chars';
    __setRedisClientForTesting(null);
  });

  afterEach(() => {
    process.env.NODE_ENV = 'test';
    __setRedisClientForTesting(null);
    process.env.NODE_ENV = origNodeEnv;
    if (origRedisUrl === undefined) delete process.env.REDIS_URL; else process.env.REDIS_URL = origRedisUrl;
    if (origDisableRedis === undefined) delete process.env.DISABLE_REDIS; else process.env.DISABLE_REDIS = origDisableRedis;
  });

  it('logout succeeds (200) and blocklists JTI when Redis is available, and fails closed (503) when Redis is unavailable', async () => {
    const fakeRedis = makeFakeRedis();
    __setRedisClientForTesting(fakeRedis);

    const rt = jwt.sign({ userId: 'u-1', jti: 'jti-logout-1' }, process.env.REFRESH_TOKEN_SECRET!, { expiresIn: '7d' });
    const resOk = createRes();
    await logout({ cookies: { refreshToken: rt } } as any, resOk);
    expect(resOk.statusCode).toBe(200);
    expect(resOk.clearedCookies).toContain('refreshToken');
    expect(fakeRedis.store.get('blocklist:jti:jti-logout-1')).toBe('true');

    // Simulate Redis disconnect in production -> MUST return 503 and NOT clear cookie or report 200
    fakeRedis.isReady = false;
    process.env.NODE_ENV = 'production';
    const rt2 = jwt.sign({ userId: 'u-1', jti: 'jti-logout-2' }, process.env.REFRESH_TOKEN_SECRET!, { expiresIn: '7d' });
    const resDown = createRes();
    await logout({ cookies: { refreshToken: rt2 } } as any, resDown);
    expect(resDown.statusCode).toBe(503);
    expect(resDown.body.code).toBe('SESSION_STORE_UNAVAILABLE');
    expect(resDown.clearedCookies).toHaveLength(0);
  });

  it('refreshToken atomically rejects concurrent replay attempts ([200, 401]) and returns 503 when Redis is unavailable', async () => {
    const fakeRedis = makeFakeRedis();
    __setRedisClientForTesting(fakeRedis);
    mockDb.user.findUnique.mockResolvedValue({
      id: 'u-1', role: 'TEACHER', email: 't@inst.test', institutionId: 'inst-a', branchId: 'br-a',
      isPrimaryManager: false, mustChangePassword: false, deletedAt: null,
    });

    const rt = jwt.sign({ userId: 'u-1', jti: 'jti-race-1' }, process.env.REFRESH_TOKEN_SECRET!, { expiresIn: '7d' });
    const res1 = createRes();
    const res2 = createRes();
    await Promise.all([
      refreshToken({ cookies: { refreshToken: rt } } as any, res1),
      refreshToken({ cookies: { refreshToken: rt } } as any, res2),
    ]);
    const codes = [res1.statusCode, res2.statusCode].sort();
    expect(codes).toEqual([200, 401]);

    // Refresh token missing jti MUST be rejected (401)
    const noJtiRt = jwt.sign({ userId: 'u-1' }, process.env.REFRESH_TOKEN_SECRET!, { expiresIn: '7d' });
    const resNoJti = createRes();
    await refreshToken({ cookies: { refreshToken: noJtiRt } } as any, resNoJti);
    expect(resNoJti.statusCode).toBe(401);

    // Redis outage -> 503 SESSION_STORE_UNAVAILABLE (not 401!)
    fakeRedis.isReady = false;
    process.env.NODE_ENV = 'production';
    const rt3 = jwt.sign({ userId: 'u-1', jti: 'jti-down-1' }, process.env.REFRESH_TOKEN_SECRET!, { expiresIn: '7d' });
    const resDown = createRes();
    await refreshToken({ cookies: { refreshToken: rt3 } } as any, resDown);
    expect(resDown.statusCode).toBe(503);
    expect(resDown.body.code).toBe('SESSION_STORE_UNAVAILABLE');
  });

  it('changePassword fails closed (503) BEFORE mutating PostgreSQL when Redis is unavailable, and revokes on recovery', async () => {
    const fakeRedis = makeFakeRedis();
    __setRedisClientForTesting(fakeRedis);
    const oldHash = await bcrypt.hash('OldPass123!', 4);
    mockDb.user.findUnique.mockResolvedValue({ id: 'u-2', password: oldHash, role: 'TEACHER', email: 't2@inst.test', deletedAt: null });

    // Redis down in production -> fails closed 503 BEFORE db.user.update
    fakeRedis.isReady = false;
    process.env.NODE_ENV = 'production';
    const resDown = createRes();
    await changePassword({
      user: { userId: 'u-2' },
      body: { currentPassword: 'OldPass123!', newPassword: 'NewPass456!' },
      cookies: {},
    } as any, resDown);
    expect(resDown.statusCode).toBe(503);
    expect(resDown.body.code).toBe('SESSION_STORE_UNAVAILABLE');
    expect(mockDb.user.update).not.toHaveBeenCalled();

    // Redis recovers -> prior revocation timestamp remains preserved and enforced
    fakeRedis.isReady = true;
    const revokedAt = await revokeAllUserSessions('u-2');
    fakeRedis.isReady = false;
    await expect(isSessionRevokedForUser('u-2', revokedAt)).rejects.toThrow();
    fakeRedis.isReady = true;
    expect(await isSessionRevokedForUser('u-2', revokedAt)).toBe(true);
    expect(await isSessionRevokedForUser('u-2', revokedAt + 1)).toBe(false);
  });
});
