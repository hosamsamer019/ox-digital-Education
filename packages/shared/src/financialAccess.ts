export type AuthoritativeFinancialAccessStatus =
  | 'LOCKED'
  | 'RESTRICTED'
  | 'GRACE_PERIOD'
  | 'ACTIVE';

const VALID_STATUSES = new Set<string>(['LOCKED', 'RESTRICTED', 'GRACE_PERIOD', 'ACTIVE']);
const STUDENT_ROLES = new Set<string>(['CENTER_STUDENT', 'ONLINE_STUDENT', 'STUDENT']);

export interface StudentTeacherAccessInput {
  status?: string | null;
  accessStatus?: string | null;
  exceptionActiveUntil?: Date | string | null;
}

export interface FinancialAccessResolution {
  allowed: boolean;
  effectiveStatus: AuthoritativeFinancialAccessStatus;
  reason?: string;
}

function normalizeFinancialStatus(
  raw: string | null | undefined
): AuthoritativeFinancialAccessStatus | null {
  if (!raw || typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  if (!VALID_STATUSES.has(upper)) return null;
  return upper as AuthoritativeFinancialAccessStatus;
}

function hasActiveManagerException(
  link: StudentTeacherAccessInput | null | undefined,
  now: Date
): boolean {
  if (!link?.exceptionActiveUntil) return false;
  const until = new Date(link.exceptionActiveUntil);
  return !Number.isNaN(until.getTime()) && until.getTime() > now.getTime();
}

/**
 * Phase 2.6.1 (POLICY 01 / C-1): Single authoritative financial access status resolver
 * shared across user-service, course-service, socketAuth, and ai-service.
 *
 * Strict Precedence: LOCKED > RESTRICTED > GRACE_PERIOD > ACTIVE
 * - User.financialAccessStatus (LOCKED / RESTRICTED) can NEVER be overridden by StudentTeacher.accessStatus = ACTIVE.
 * - Missing, null, or unrecognized status fails closed (LOCKED / allowed: false).
 * - Suspended / inactive StudentTeacher link (status !== 'ACTIVE') fails closed.
 * - Explicit, non-expired manager exception (exceptionActiveUntil > now) overrides link-level lock/restriction only.
 */
export function resolveAuthoritativeFinancialAccess(
  role: string,
  userFinancialStatus: string | null | undefined,
  teacherLinks?: StudentTeacherAccessInput | StudentTeacherAccessInput[] | null,
  now: Date = new Date()
): FinancialAccessResolution {
  const normRole = (role || '').trim().toUpperCase();
  if (!STUDENT_ROLES.has(normRole)) {
    return { allowed: true, effectiveStatus: 'ACTIVE' };
  }

  // 1. Account-level status must be valid; missing/invalid fails closed
  const userStatus = normalizeFinancialStatus(userFinancialStatus);
  if (!userStatus) {
    return {
      allowed: false,
      effectiveStatus: 'LOCKED',
      reason: 'INVALID_OR_MISSING_USER_FINANCIAL_STATUS',
    };
  }

  // 2. Account-level LOCKED / RESTRICTED strictly supersedes any StudentTeacher.accessStatus = ACTIVE
  if (userStatus === 'LOCKED') {
    return { allowed: false, effectiveStatus: 'LOCKED', reason: 'USER_ACCOUNT_LOCKED' };
  }
  if (userStatus === 'RESTRICTED') {
    return { allowed: false, effectiveStatus: 'RESTRICTED', reason: 'USER_ACCOUNT_RESTRICTED' };
  }

  // 3. Evaluate teacher link(s) when present
  const linksArray: StudentTeacherAccessInput[] = Array.isArray(teacherLinks)
    ? teacherLinks
    : teacherLinks
      ? [teacherLinks]
      : [];

  if (linksArray.length > 0) {
    let anyActiveLinkAllowed = false;
    let sawLocked = false;
    let sawRestricted = false;
    let sawGrace = false;

    for (const link of linksArray) {
      const linkState = (link.status || '').trim().toUpperCase();
      if (linkState !== 'ACTIVE') {
        sawLocked = true;
        continue;
      }

      const linkAccess = normalizeFinancialStatus(link.accessStatus);
      if (!linkAccess) {
        sawLocked = true;
        continue;
      }

      if (linkAccess === 'ACTIVE') {
        anyActiveLinkAllowed = true;
      } else if (linkAccess === 'GRACE_PERIOD') {
        anyActiveLinkAllowed = true;
        sawGrace = true;
      } else if (hasActiveManagerException(link, now)) {
        anyActiveLinkAllowed = true;
      } else if (linkAccess === 'LOCKED') {
        sawLocked = true;
      } else if (linkAccess === 'RESTRICTED') {
        sawRestricted = true;
      }
    }

    if (!anyActiveLinkAllowed) {
      const effective: AuthoritativeFinancialAccessStatus = sawLocked
        ? 'LOCKED'
        : sawRestricted
          ? 'RESTRICTED'
          : 'LOCKED';
      return { allowed: false, effectiveStatus: effective, reason: 'TEACHER_LINK_BLOCKED' };
    }

    const allowedStatus: AuthoritativeFinancialAccessStatus =
      userStatus === 'GRACE_PERIOD' || sawGrace ? 'GRACE_PERIOD' : 'ACTIVE';
    return { allowed: true, effectiveStatus: allowedStatus };
  }

  return { allowed: true, effectiveStatus: userStatus };
}
