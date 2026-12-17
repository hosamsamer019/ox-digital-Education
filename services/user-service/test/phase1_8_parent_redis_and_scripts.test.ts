import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';

const { mockDb } = vi.hoisted(() => ({ mockDb: { user: { findMany: vi.fn() } } as any }));

vi.mock('../../../packages/database/src/index.js', () => ({
  db: mockDb,
}));

import { getParentChildren } from '../src/controllers/user.controller.js';
import { verifyToken } from '../src/middlewares/auth.middleware.js';
import {
  isSessionRevokedForUser,
  revokeAllUserSessions,
  __setRedisClientForTesting,
  SessionStoreUnavailableError,
} from '../../../packages/shared/src/redis.js';

function createRes() {
  const res: any = { statusCode: 200, body: undefined as any, status(c: number) { this.statusCode = c; return this; }, json(p: any) { this.body = p; return this; } };
  return res;
}

describe('Phase 1.8 — Parent-Child Isolation, Shared Redis Fail-Closed & Local Script Safety', () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origRedisUrl = process.env.REDIS_URL;
  const origDisableRedis = process.env.DISABLE_REDIS;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'phase18-user-jwt-secret-key-at-least-32-chars';
    __setRedisClientForTesting(null);
  });

  afterEach(() => {
    process.env.NODE_ENV = 'test';
    __setRedisClientForTesting(null);
    process.env.NODE_ENV = origNodeEnv;
    if (origRedisUrl === undefined) delete process.env.REDIS_URL; else process.env.REDIS_URL = origRedisUrl;
    if (origDisableRedis === undefined) delete process.env.DISABLE_REDIS; else process.env.DISABLE_REDIS = origDisableRedis;
  });

  it('SEC-07: getParentChildren enforces authoritative institutionId and fails closed when missing', async () => {
    // Missing institutionId -> 403
    const resMissing = createRes();
    await getParentChildren({ user: { userId: 'parent-1', role: 'PARENT', institutionId: null } }, resMissing);
    expect(resMissing.statusCode).toBe(403);
    expect(mockDb.user.findMany).not.toHaveBeenCalled();

    // Non-parent role -> 403
    const resRole = createRes();
    await getParentChildren({ user: { userId: 'teacher-1', role: 'TEACHER', institutionId: 'inst-a' } }, resRole);
    expect(resRole.statusCode).toBe(403);

    // Valid parent -> where clause strictly scopes to { parentId, institutionId, deletedAt: null }
    mockDb.user.findMany.mockResolvedValueOnce([{ id: 'child-a', name: 'Ali', institutionId: 'inst-a' }]);
    const resOk = createRes();
    await getParentChildren({ user: { userId: 'parent-1', role: 'PARENT', institutionId: 'inst-a' } }, resOk);
    expect(resOk.statusCode).toBe(200);
    expect(mockDb.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { parentId: 'parent-1', institutionId: 'inst-a', deletedAt: null },
    }));
  });

  it('SEC-10: shared Redis enforces fail-closed SessionStoreUnavailableError when disconnected/missing in prod or configured dev, and rejects missing iat', async () => {
    // Missing iat -> fail closed (treated as revoked)
    expect(await isSessionRevokedForUser('u-1', undefined)).toBe(true);

    // Connected fake Redis enforces cross-service revocation
    const store = new Map<string, string>();
    const fakeReadyRedis = {
      isReady: true,
      setEx: vi.fn(async (k: string, _ttl: number, v: string) => { store.set(k, v); }),
      get: vi.fn(async (k: string) => store.get(k) ?? null),
    };
    __setRedisClientForTesting(fakeReadyRedis);
    const revokedAt = await revokeAllUserSessions('u-shared');
    expect(await isSessionRevokedForUser('u-shared', revokedAt)).toBe(true);
    expect(await isSessionRevokedForUser('u-shared', revokedAt + 1)).toBe(false);

    // Disconnected client (isReady: false) in production MUST throw SessionStoreUnavailableError
    __setRedisClientForTesting({ isReady: false, get: vi.fn() });
    process.env.NODE_ENV = 'production';
    await expect(isSessionRevokedForUser('u-shared', revokedAt + 1)).rejects.toBeInstanceOf(SessionStoreUnavailableError);

    // Missing client when REDIS_URL is configured in development (not disabled) MUST also throw SessionStoreUnavailableError
    process.env.NODE_ENV = 'test';
    __setRedisClientForTesting(null);
    process.env.NODE_ENV = 'development';
    process.env.REDIS_URL = 'redis://127.0.0.1:6385';
    delete process.env.DISABLE_REDIS;
    await expect(isSessionRevokedForUser('u-shared', revokedAt + 1)).rejects.toBeInstanceOf(SessionStoreUnavailableError);

    // And user-service verifyToken maps that error to 503 SESSION_STORE_UNAVAILABLE
    const token = jwt.sign({ userId: 'u-shared', role: 'TEACHER', institutionId: 'inst-a' }, process.env.JWT_SECRET!);
    const res503 = createRes();
    const next = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${token}` } } as any, res503, next);
    expect(res503.statusCode).toBe(503);
    expect(res503.body.code).toBe('SESSION_STORE_UNAVAILABLE');
    expect(next).not.toHaveBeenCalled();
  });

  it('Local Env Safety: stop_server.bat never targets production compose and docker-compose.yml binds all ports to 127.0.0.1', () => {
    const repoRoot = path.resolve(process.cwd(), '../..');
    const stopBat = fs.readFileSync(path.join(repoRoot, 'stop_server.bat'), 'utf8');
    // Must not execute production compose or broad node kills (comments explaining policy are fine; check executable lines)
    const execLines = stopBat
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.toLowerCase().startsWith('rem ') && !l.startsWith('::'));
    const execBody = execLines.join('\n');
    expect(execBody).not.toContain('docker-compose.production.yml');
    expect(execBody).not.toContain('.env.production');
    expect(execBody).not.toMatch(/docker\s+compose\s+down/i);
    expect(execBody).toContain('ox-digital-verify-postgres');
    expect(execBody).toContain('ox-digital-verify-redis');
    expect(execBody).toContain('docker inspect --type container --format "{{.Name}}"');

    const devCompose = fs.readFileSync(path.join(repoRoot, 'docker-compose.yml'), 'utf8');
    const portLines = devCompose
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^-\s*".*:\d+"/.test(l));
    expect(portLines.length).toBeGreaterThanOrEqual(8);
    for (const pl of portLines) {
      expect(pl, `Unbound port in docker-compose.yml: ${pl}`).toMatch(/^-\s*"127\.0\.0\.1:/);
    }
  });
});
