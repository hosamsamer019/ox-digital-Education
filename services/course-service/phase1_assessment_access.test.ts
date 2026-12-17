import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockDb = vi.hoisted(() => ({
  assessment: { findUnique: vi.fn() },
  studentTeacher: { findUnique: vi.fn() }
}));

vi.mock('../../packages/database/src/index.js', () => ({
  db: mockDb
}));

import { enforceAssessmentTeacherFinancialAccess } from './src/controllers/assessment.controller.js';
import { db } from '../../packages/database/src/index.js';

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

describe('Phase 1.2 Assessment Teacher-Scoped Financial Access Middleware (Unit/Mocked — No DB)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks a student from accessing an assessment owned by a restricted Teacher A even if active under Teacher B', async () => {
    vi.spyOn(db.assessment, 'findUnique').mockResolvedValue({
      id: 'assm-a',
      teacherId: 'teacher-a',
      course: { institutionId: 'inst-1' },
      teacher: { institutionId: 'inst-1' }
    } as any);
    vi.spyOn(db.studentTeacher, 'findUnique').mockResolvedValue({
      status: 'ACTIVE',
      accessStatus: 'LOCKED',
      exceptionActiveUntil: null
    } as any);

    const next = vi.fn();
    const res = createMockRes();
    await enforceAssessmentTeacherFinancialAccess(
      {
        user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1', financialAccessStatus: 'ACTIVE' },
        params: { id: 'assm-a' },
        body: { teacherId: 'teacher-b' } // Client-supplied teacherId must be ignored
      } as any,
      res,
      next
    );

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
    expect(res.body?.code).toBe('FINANCIAL_RESTRICTED');
  });

  it('allows the same student to access an assessment owned by eligible Teacher B', async () => {
    vi.spyOn(db.assessment, 'findUnique').mockResolvedValue({
      id: 'assm-b',
      teacherId: 'teacher-b',
      course: { institutionId: 'inst-1' },
      teacher: { institutionId: 'inst-1' }
    } as any);
    vi.spyOn(db.studentTeacher, 'findUnique').mockResolvedValue({
      status: 'ACTIVE',
      accessStatus: 'ACTIVE',
      exceptionActiveUntil: null
    } as any);

    const next = vi.fn();
    const res = createMockRes();
    await enforceAssessmentTeacherFinancialAccess(
      {
        user: { userId: 'stu-1', role: 'CENTER_STUDENT', institutionId: 'inst-1', financialAccessStatus: 'RESTRICTED' },
        params: { id: 'assm-b' }
      } as any,
      res,
      next
    );

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(200);
  });

  it('blocks cross-institution assessment access and permits Teacher/Manager access', async () => {
    vi.spyOn(db.assessment, 'findUnique').mockResolvedValue({
      id: 'assm-foreign',
      teacherId: 'teacher-foreign',
      course: { institutionId: 'inst-2' },
      teacher: { institutionId: 'inst-2' }
    } as any);

    const nextForeign = vi.fn();
    const resForeign = createMockRes();
    await enforceAssessmentTeacherFinancialAccess(
      {
        user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1' },
        params: { id: 'assm-foreign' }
      } as any,
      resForeign,
      nextForeign
    );
    expect(nextForeign).not.toHaveBeenCalled();
    expect(resForeign.statusCode).toBe(403);

    const nextTeacher = vi.fn();
    const resTeacher = createMockRes();
    await enforceAssessmentTeacherFinancialAccess(
      {
        user: { userId: 'teacher-a', role: 'TEACHER', institutionId: 'inst-1' },
        params: { id: 'assm-a' }
      } as any,
      resTeacher,
      nextTeacher
    );
    expect(nextTeacher).toHaveBeenCalledTimes(1);
  });
});
