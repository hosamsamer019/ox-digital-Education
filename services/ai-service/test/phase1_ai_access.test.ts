import { describe, it, expect, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { evaluateAiFinancialAccess, verifyToken } from '../src/middlewares/auth.middleware.js';

function createMockRes() {
  const res: any = {};
  res.statusCode = 200;
  res.body = undefined;
  res.status = vi.fn((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = vi.fn((payload: any) => {
    res.body = payload;
    return res;
  });
  return res;
}

describe('Phase 1.2 All-Eligible-Teachers AI Financial Access & Token Guards (Unit — No DB)', () => {
  it('retains AI access when student is LOCKED under Teacher A but ACTIVE or GRACE_PERIOD under Teacher B (Center & Online)', () => {
    const links = [
      { status: 'ACTIVE', accessStatus: 'LOCKED' },
      { status: 'ACTIVE', accessStatus: 'GRACE_PERIOD' }
    ];
    expect(evaluateAiFinancialAccess('CENTER_STUDENT', 'RESTRICTED', links).allowed).toBe(true);
    expect(evaluateAiFinancialAccess('ONLINE_STUDENT', 'LOCKED', links).allowed).toBe(true);
  });

  it('blocks AI access when ALL eligible assigned teachers are LOCKED or RESTRICTED', () => {
    const allLocked = [
      { status: 'ACTIVE', accessStatus: 'LOCKED' },
      { status: 'ACTIVE', accessStatus: 'RESTRICTED' }
    ];
    const allRestricted = [
      { status: 'ACTIVE', accessStatus: 'RESTRICTED' }
    ];

    expect(evaluateAiFinancialAccess('CENTER_STUDENT', 'ACTIVE', allLocked)).toEqual({ allowed: false, effectiveStatus: 'LOCKED' });
    expect(evaluateAiFinancialAccess('ONLINE_STUDENT', 'ACTIVE', allRestricted)).toEqual({ allowed: false, effectiveStatus: 'RESTRICTED' });
  });

  it('handles valid vs expired exceptions and ignores inactive relationships', () => {
    const future = new Date(Date.now() + 60_000);
    const past = new Date(Date.now() - 60_000);

    expect(evaluateAiFinancialAccess('ONLINE_STUDENT', 'LOCKED', [{ status: 'ACTIVE', accessStatus: 'LOCKED', exceptionActiveUntil: future }]).allowed).toBe(true);
    expect(evaluateAiFinancialAccess('ONLINE_STUDENT', 'LOCKED', [{ status: 'ACTIVE', accessStatus: 'LOCKED', exceptionActiveUntil: past }]).allowed).toBe(false);
    // Inactive link is not eligible -> falls back to account-level status
    expect(evaluateAiFinancialAccess('ONLINE_STUDENT', 'LOCKED', [{ status: 'INACTIVE', accessStatus: 'ACTIVE' }]).allowed).toBe(false);
  });

  it('rejects external-student and video-stream tokens in verifyToken', async () => {
    process.env.JWT_SECRET = 'unit-test-secret';
    const next = vi.fn();

    const extToken = jwt.sign({ userId: 'ext-1', role: 'EXTERNAL_STUDENT', isExternalStudent: true }, process.env.JWT_SECRET);
    const resExt = createMockRes();
    await verifyToken({ headers: { authorization: `Bearer ${extToken}` } } as any, resExt, next);
    expect(resExt.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();

    const videoToken = jwt.sign({ userId: 'stu-1', role: 'ONLINE_STUDENT', purpose: 'video-stream', lessonId: 'les-1' }, process.env.JWT_SECRET);
    const resVideo = createMockRes();
    await verifyToken({ headers: { authorization: `Bearer ${videoToken}` } } as any, resVideo, next);
    expect(resVideo.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });
});
