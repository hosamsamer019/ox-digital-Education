import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';

const { mockDb, mockAuthState } = vi.hoisted(() => ({
  mockDb: {
    chatMessage: { count: vi.fn() },
    chatSession: { count: vi.fn(), findMany: vi.fn() },
  },
  mockAuthState: vi.fn(),
}));

vi.mock('../../../packages/database/src/index.js', () => ({ db: mockDb }));
vi.mock('@smartmath/database', () => ({
  verifyAuthoritativeAccountState: mockAuthState,
  db: mockDb,
}));
vi.mock('../src/services/chat.service.js', () => ({
  ChatService: { checkRateLimit: vi.fn().mockResolvedValue(true) },
}));

import { verifyToken } from '../src/middlewares/auth.middleware.js';
import { revokeAllUserSessions } from '@shared/utils';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined };
  res.status = vi.fn((code: number) => { res.statusCode = code; return res; });
  res.json = vi.fn((payload: any) => { res.body = payload; return res; });
  return res;
}

describe('SEC-04 / SEC-07 / SEC-10: AI Service Runtime Behavioral Security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = 'test-ai-jwt-secret-1234567890';
    process.env.NODE_ENV = 'test';
    process.env.DISABLE_REDIS = 'true';
  });

  it('SEC-04: ai-service verifyToken rejects video-ticket tokens (purpose or type)', async () => {
    const ticket = jwt.sign({ userId: 'u1', lessonId: 'l1', type: 'video-ticket' }, process.env.JWT_SECRET!);
    const res = makeRes();
    const next = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${ticket}` } } as any, res, next);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('SEC-10: ai-service verifyToken rejects sessions revoked via Redis user revocation', async () => {
    const oldToken = jwt.sign({ userId: 'u-revoked-ai', role: 'TEACHER', iat: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET!);
    await revokeAllUserSessions('u-revoked-ai');
    const res = makeRes();
    const next = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${oldToken}` } } as any, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe('SESSION_REVOKED');
    expect(next).not.toHaveBeenCalled();
  });

  it('SEC-07: /api/ai/analytics & /api/ai/metrics enforce isPrimaryManager, fail-closed institutionId, and scoped queries at runtime', async () => {
    const { default: app } = await import('../src/index.js');
    const stack = (app as any)._router?.stack || [];
    const findHandler = (routePath: string) => {
      const layer = stack.find((l: any) => l.route?.path === routePath);
      expect(layer).toBeDefined();
      const routeStack = layer.route.stack;
      return routeStack[routeStack.length - 1].handle;
    };

    const analyticsHandler = findHandler('/api/ai/analytics');
    const metricsHandler = findHandler('/api/ai/metrics');

    // Non-primary ADMIN denied on both
    const resNonPm = makeRes();
    await analyticsHandler({ user: { userId: 'a1', role: 'ADMIN', isPrimaryManager: false, institutionId: 'inst-A' } } as any, resNonPm);
    expect(resNonPm.statusCode).toBe(403);

    const resMetricsNonPm = makeRes();
    await metricsHandler({ user: { userId: 'a1', role: 'ADMIN', isPrimaryManager: false, institutionId: 'inst-A' } } as any, resMetricsNonPm);
    expect(resMetricsNonPm.statusCode).toBe(403);

    // Missing institutionId denied on analytics
    const resNoInst = makeRes();
    await analyticsHandler({ user: { userId: 'pm1', role: 'ADMIN', isPrimaryManager: true, institutionId: null } } as any, resNoInst);
    expect(resNoInst.statusCode).toBe(403);

    // Authorized Primary Manager gets strictly institution-scoped analytics and empty cross-tenant recent records
    mockDb.chatMessage.count.mockResolvedValue(3);
    mockDb.chatSession.findMany.mockResolvedValue([]);
    const resOk = makeRes();
    await analyticsHandler({ user: { userId: 'pm1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resOk);
    expect(resOk.statusCode).toBe(200);
    expect(mockDb.chatMessage.count).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ session: expect.objectContaining({ user: expect.objectContaining({ institutionId: 'inst-A' }) }) })
    }));

    const resMetricsOk = makeRes();
    await metricsHandler({ user: { userId: 'pm1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-A' } } as any, resMetricsOk);
    expect(resMetricsOk.statusCode).toBe(200);
    expect(resMetricsOk.body.institutionId).toBe('inst-A');
    expect(resMetricsOk.body.recent).toEqual([]);
  }, 20000);
});
