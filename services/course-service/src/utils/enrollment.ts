import { db } from '../../../../packages/database/src/index.js';
import { resolveAuthoritativeFinancialAccess } from '@shared/utils';

const STUDENT_ROLES = new Set(['CENTER_STUDENT', 'ONLINE_STUDENT', 'STUDENT']);

export interface StudentTeacherLinkState {
  status: string;
  accessStatus?: string | null;
  exceptionActiveUntil?: Date | string | null;
}

/**
 * Phase 2.6.1 (POLICY 01 / C-1): Delegates strictly to the single authoritative
 * financial access resolver (LOCKED > RESTRICTED > GRACE_PERIOD > ACTIVE).
 * User.financialAccessStatus (LOCKED / RESTRICTED) can NEVER be overridden by StudentTeacher.accessStatus = ACTIVE.
 */
export function isTeacherScopedStudentAccessAllowed(
  role: string,
  userFinancialStatus: string | null | undefined,
  teacherLink: StudentTeacherLinkState | null | undefined,
  now: Date = new Date()
): boolean {
  return resolveAuthoritativeFinancialAccess(role, userFinancialStatus, teacherLink, now).allowed;
}

export const checkUserEnrollment = async (user: any, courseId: string): Promise<boolean> => {
  if (!user) return false;
  
  const userId = user.userId || user.id || user.sub;
  if (!userId) return false;

  let role = '';
  let userInstitutionId: string | null = null;
  let isPrimaryManager = false;
  let financialAccessStatus: string | null = null;

  // Authoritative server-side account verification (fail-closed on missing, deleted, or DB error)
  try {
    const dbUser = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        institutionId: true,
        isPrimaryManager: true,
        financialAccessStatus: true,
        deletedAt: true
      }
    });

    if (!dbUser || dbUser.deletedAt) {
      return false;
    }

    role = (dbUser.role || '').toUpperCase();
    userInstitutionId = dbUser.institutionId;
    isPrimaryManager = Boolean(dbUser.isPrimaryManager);
    financialAccessStatus = dbUser.financialAccessStatus || null;
  } catch (e) {
    // Fail closed on DB verification error — never fall back to stale JWT claims
    return false;
  }

  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { id: true, teacherId: true, institutionId: true, status: true }
  });
  if (!course) return false;

  // Tenant Isolation:
  // Case A: Legacy unscoped course (institutionId is null)
  if (!course.institutionId) {
    // Only the verified owner teacher can access a legacy unscoped course
    if (role === 'TEACHER' && course.teacherId === userId) {
      return true;
    }
    // Arbitrary managers, students, and other teachers are strictly rejected (fail closed)
    return false;
  }

  // Case B: Scoped institution course — strictly require matching authenticated institution
  if (!userInstitutionId || userInstitutionId !== course.institutionId) {
    return false;
  }

  const isManagerOrAdmin =
    (role === 'ADMIN' || role === 'PRIMARY_MANAGER') && isPrimaryManager;

  // Managers/Admins can access courses within their authenticated institution
  if (isManagerOrAdmin) {
    return true;
  }

  // Teachers: strictly limited to courses they own.
  // Viewing another teacher's course never authorizes video media or privileged tickets.
  // A teacher ticket is NEVER accepted as a student authorization.
  if (role === 'TEACHER') {
    return course.teacherId === userId;
  }

  // Students: require published course, teacher-scoped financial access, and enrollment record
  if (course.status !== 'PUBLISHED') {
    return false;
  }

  if (STUDENT_ROLES.has(role)) {
    const teacherLink = course.teacherId
      ? await db.studentTeacher.findUnique({
          where: {
            studentId_teacherId: {
              studentId: userId,
              teacherId: course.teacherId
            }
          },
          select: {
            status: true,
            accessStatus: true,
            exceptionActiveUntil: true
          }
        })
      : null;

    if (!isTeacherScopedStudentAccessAllowed(role, financialAccessStatus, teacherLink)) {
      return false;
    }
  }

  const enrollment = await db.courseEnrollment.findFirst({
    where: { studentId: userId, courseId: courseId }
  });
  return Boolean(enrollment);
};
