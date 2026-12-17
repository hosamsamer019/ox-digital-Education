import { describe, it, expect } from 'vitest';
import { isTeacherScopedStudentAccessAllowed } from './src/utils/enrollment.js';

describe('Phase 1.2 Teacher-Scoped Financial Access Enforcement (Unit — No DB)', () => {
  it('blocks both CENTER_STUDENT and ONLINE_STUDENT when their StudentTeacher link is LOCKED or RESTRICTED', () => {
    expect(isTeacherScopedStudentAccessAllowed('CENTER_STUDENT', 'ACTIVE', { status: 'ACTIVE', accessStatus: 'LOCKED' })).toBe(false);
    expect(isTeacherScopedStudentAccessAllowed('ONLINE_STUDENT', 'ACTIVE', { status: 'ACTIVE', accessStatus: 'RESTRICTED' })).toBe(false);
  });

  it('allows access to Teacher B course when Teacher A is locked/restricted and Teacher B is ACTIVE or GRACE_PERIOD', () => {
    expect(isTeacherScopedStudentAccessAllowed('CENTER_STUDENT', 'RESTRICTED', { status: 'ACTIVE', accessStatus: 'ACTIVE' })).toBe(true);
    expect(isTeacherScopedStudentAccessAllowed('ONLINE_STUDENT', 'LOCKED', { status: 'ACTIVE', accessStatus: 'GRACE_PERIOD' })).toBe(true);
  });

  it('allows access with a valid future exception and blocks when the exception has expired', () => {
    const future = new Date(Date.now() + 3600 * 1000);
    const past = new Date(Date.now() - 3600 * 1000);

    expect(isTeacherScopedStudentAccessAllowed('ONLINE_STUDENT', 'LOCKED', { status: 'ACTIVE', accessStatus: 'LOCKED', exceptionActiveUntil: future })).toBe(true);
    expect(isTeacherScopedStudentAccessAllowed('ONLINE_STUDENT', 'LOCKED', { status: 'ACTIVE', accessStatus: 'LOCKED', exceptionActiveUntil: past })).toBe(false);
  });

  it('blocks inactive or transferred StudentTeacher relationships', () => {
    expect(isTeacherScopedStudentAccessAllowed('CENTER_STUDENT', 'ACTIVE', { status: 'INACTIVE', accessStatus: 'ACTIVE' })).toBe(false);
    expect(isTeacherScopedStudentAccessAllowed('ONLINE_STUDENT', 'ACTIVE', { status: 'TRANSFERRED', accessStatus: 'ACTIVE' })).toBe(false);
  });

  it('fails closed for unlinked students whose account-level status is LOCKED or RESTRICTED, and allows non-student roles', () => {
    expect(isTeacherScopedStudentAccessAllowed('ONLINE_STUDENT', 'LOCKED', null)).toBe(false);
    expect(isTeacherScopedStudentAccessAllowed('CENTER_STUDENT', 'RESTRICTED', null)).toBe(false);
    expect(isTeacherScopedStudentAccessAllowed('TEACHER', 'LOCKED', null)).toBe(true);
    expect(isTeacherScopedStudentAccessAllowed('ADMIN', 'RESTRICTED', null)).toBe(true);
  });
});
