import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import path from 'path';

const { mockIsSessionRevokedForUser } = vi.hoisted(() => ({ mockIsSessionRevokedForUser: vi.fn() }));

vi.mock('@shared/utils', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    isSessionRevokedForUser: (...args: any[]) => mockIsSessionRevokedForUser(...args),
  };
});

import { AIPerformanceMonitor } from '../src/services/monitor.service.js';
import { resolveAiServiceEnvCandidates, loadAiServiceEnv } from '../src/config/envLoader.js';
import { verifyToken } from '../src/middlewares/auth.middleware.js';

function createRes() {
  const res: any = { statusCode: 200, body: undefined as any, status(c: number) { this.statusCode = c; return this; }, json(p: any) { this.body = p; return this; } };
  return res;
}

describe('Phase 1.8 — AI Metrics Partitioning, Env Loading Isolation & Redis Fail-Closed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'phase18-ai-jwt-secret-key-at-least-32-chars';
    AIPerformanceMonitor.__resetForTesting();
    mockIsSessionRevokedForUser.mockResolvedValue(false);
  });

  it('SEC-07: AIPerformanceMonitor partitions metrics strictly by institutionId and fails closed on missing institutionId', () => {
    AIPerformanceMonitor.record({
      requestId: 'req-a1', institutionId: 'inst-a', model: 'model-a', questionCount: 5,
      promptTokens: 100, completionTokens: 200, totalTokens: 300, modelDuration: 500,
      validationDuration: 50, retryCount: 0, totalDuration: 550, success: true, timestamp: new Date(),
    });
    AIPerformanceMonitor.record({
      requestId: 'req-b1', institutionId: 'inst-b', model: 'model-b', questionCount: 10,
      promptTokens: 500, completionTokens: 500, totalTokens: 1000, modelDuration: 900,
      validationDuration: 100, retryCount: 1, totalDuration: 1000, success: true, timestamp: new Date(),
    });
    AIPerformanceMonitor.record({
      requestId: 'req-unowned', institutionId: null, model: 'model-x', questionCount: 2,
      promptTokens: 10, completionTokens: 10, totalTokens: 20, modelDuration: 100,
      validationDuration: 10, retryCount: 0, totalDuration: 110, success: true, timestamp: new Date(),
    });

    const mA = AIPerformanceMonitor.getMetrics('inst-a');
    expect(mA.totalRequests).toBe(1);
    expect(mA.totalTokensUsed).toBe(300);
    expect(mA.modelDistribution).toEqual({ 'model-a': 1 });

    const mB = AIPerformanceMonitor.getMetrics('inst-b');
    expect(mB.totalRequests).toBe(1);
    expect(mB.totalTokensUsed).toBe(1000);
    expect(mB.modelDistribution).toEqual({ 'model-b': 1 });

    // Missing / empty institutionId returns zero summary (never leaks global metrics)
    expect(AIPerformanceMonitor.getMetrics(null).totalRequests).toBe(0);
    expect(AIPerformanceMonitor.getMetrics('').totalRequests).toBe(0);
    expect(AIPerformanceMonitor.getRecentRecords('inst-a')).toHaveLength(1);
    expect(AIPerformanceMonitor.getRecentRecords(null)).toHaveLength(0);
  });

  it('Local Env Safety: loadAiServiceEnv NEVER loads .env.production in local/development mode', () => {
    const devCandidates = resolveAiServiceEnvCandidates('/repo/services/ai-service', 'development');
    expect(devCandidates.some((p) => p.includes('.env.production'))).toBe(false);
    expect(devCandidates.some((p) => p.includes('..'))).toBe(false);

    const configured: string[] = [];
    loadAiServiceEnv(
      '/repo/services/ai-service',
      'development',
      () => true,
      (opts) => { configured.push(opts.path); }
    );
    expect(configured.every((p) => !p.includes('.env.production'))).toBe(true);
    expect(configured).toContain(path.resolve('/repo/services/ai-service', '.env'));

    // Production explicitly permits .env.production
    const prodCandidates = resolveAiServiceEnvCandidates('/app', 'production');
    expect(prodCandidates.some((p) => p.endsWith('.env.production'))).toBe(true);
  });

  it('SEC-10: ai-service verifyToken fails closed with 503 when Redis revocation store is unavailable', async () => {
    const token = jwt.sign({ userId: 'u-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-a' }, process.env.JWT_SECRET!);
    mockIsSessionRevokedForUser.mockRejectedValueOnce(Object.assign(new Error('redis down'), { code: 'SESSION_STORE_UNAVAILABLE' }));
    const res = createRes();
    const next = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${token}` } } as any, res, next);
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe('SESSION_STORE_UNAVAILABLE');
    expect(next).not.toHaveBeenCalled();
  });
});
