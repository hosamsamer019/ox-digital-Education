import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { isSessionRevokedForUser, isTokenBlocklisted } from '@shared/utils';

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    role: string;
    email: string;
    institutionId?: string | null;
    branchId?: string | null;
    isPrimaryManager?: boolean;
    mustChangePassword?: boolean;
  };
}

const BLOCKED_AI_FINANCIAL_STATUSES = new Set(['LOCKED', 'RESTRICTED']);

export interface AiTeacherLinkState {
  status: string;
  accessStatus?: string | null;
  exceptionActiveUntil?: Date | string | null;
}

/**
 * Approved AI Financial Access Rule:
 * - Applies to BOTH CENTER_STUDENT and ONLINE_STUDENT.
 * - Evaluated against the student's eligible active teacher relationships.
 * - If at least one eligible assigned teacher relationship is ACTIVE/GRACE_PERIOD (or has an active exception),
 *   the student retains AI access.
 * - Block AI access ONLY when ALL eligible assigned teacher relationships are LOCKED/RESTRICTED
 *   (or when no assigned teacher relationships exist and account-level status is LOCKED/RESTRICTED).
 */
export function evaluateAiFinancialAccess(
  role: string,
  userFinancialStatus: string | null | undefined,
  activeTeacherLinks: AiTeacherLinkState[],
  now: Date = new Date()
): { allowed: boolean; effectiveStatus: string } {
  const normRole = (role || '').toUpperCase();
  if (normRole !== 'CENTER_STUDENT' && normRole !== 'ONLINE_STUDENT' && normRole !== 'STUDENT') {
    return { allowed: true, effectiveStatus: 'ACTIVE' };
  }

  const eligibleLinks = activeTeacherLinks.filter(l => (l.status || '').toUpperCase() === 'ACTIVE');
  if (eligibleLinks.length > 0) {
    const hasEligibleActiveTeacher = eligibleLinks.some((link) => {
      const st = (link.accessStatus || '').toUpperCase();
      if (st === 'ACTIVE' || st === 'GRACE_PERIOD') return true;
      if (link.exceptionActiveUntil) {
        const until = new Date(link.exceptionActiveUntil);
        if (!Number.isNaN(until.getTime()) && until > now) return true;
      }
      return false;
    });

    if (hasEligibleActiveTeacher) {
      return { allowed: true, effectiveStatus: 'ACTIVE' };
    }

    const hasLocked = eligibleLinks.some(l => (l.accessStatus || '').toUpperCase() === 'LOCKED');
    return { allowed: false, effectiveStatus: hasLocked ? 'LOCKED' : 'RESTRICTED' };
  }

  const normFin = (userFinancialStatus || '').toUpperCase();
  if (BLOCKED_AI_FINANCIAL_STATUSES.has(normFin)) {
    return { allowed: false, effectiveStatus: normFin };
  }
  return { allowed: true, effectiveStatus: normFin || 'ACTIVE' };
}

export const verifyToken = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Authentication token required' });
  }

  try {
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured');
    const decoded = jwt.verify(token, process.env.JWT_SECRET) as any;
    
    if (decoded.isGuest || decoded.isExternalStudent || (decoded.role || '').toUpperCase() === 'EXTERNAL_STUDENT') {
      return res.status(403).json({ message: 'Forbidden: Guest and external student accounts cannot access AI services.' });
    }

    if (decoded.purpose === 'video-stream' || decoded.type === 'video-ticket') {
      return res.status(403).json({ message: 'Forbidden: Video stream tickets cannot be used for AI services.' });
    }

    req.user = decoded;

    // Phase 5.2.3: Authoritative Database Account State Verification (Fail-Closed)
    const userId = decoded.userId || decoded.id;
    if (!userId) {
      return res.status(401).json({
        message: 'Unauthorized: Invalid token payload, missing user ID',
        code: 'UNAUTHORIZED_NO_USER_ID'
      });
    }

    // SEC-10: Reject tokens issued before user-level session revocation (e.g., password reset/change)
    if (decoded.jti && typeof isTokenBlocklisted === 'function' && await isTokenBlocklisted(decoded.jti)) {
      return res.status(401).json({ message: 'Session has been revoked. Please log in again.', code: 'SESSION_REVOKED' });
    }
    if (await isSessionRevokedForUser(userId, decoded.iat)) {
      return res.status(401).json({
        message: 'Session has been revoked. Please log in again.',
        code: 'SESSION_REVOKED'
      });
    }

    const { verifyAuthoritativeAccountState, db } = await import('@smartmath/database');
    const authResult = await verifyAuthoritativeAccountState(userId);

    if (!authResult.success) {
      return res.status(authResult.status || 401).json({
        message: authResult.message,
        code: authResult.code
      });
    }

    const dbUser = authResult.user!;
    req.user = {
      ...decoded,
      userId: dbUser.id,
      role: dbUser.role,
      email: dbUser.email,
      institutionId: dbUser.institutionId,
      branchId: dbUser.branchId,
      isPrimaryManager: dbUser.isPrimaryManager,
      mustChangePassword: dbUser.mustChangePassword
    };

    // Fail-Closed First-Login Enforcement
    if (dbUser.mustChangePassword) {
      return res.status(403).json({
        message: 'Forbidden: Temporary password must be replaced before accessing application resources.',
        code: 'PASSWORD_CHANGE_REQUIRED'
      });
    }

    // Teacher-Scoped All-Eligible-Teachers AI Financial Access Enforcement
    if (dbUser.role === 'CENTER_STUDENT' || dbUser.role === 'ONLINE_STUDENT') {
      const teacherLinks = await db.studentTeacher.findMany({
        where: { studentId: dbUser.id, status: 'ACTIVE' },
        select: { status: true, accessStatus: true, exceptionActiveUntil: true }
      });

      const aiAccess = evaluateAiFinancialAccess(dbUser.role, dbUser.financialAccessStatus, teacherLinks);
      if (!aiAccess.allowed) {
        return res.status(403).json({
          message: 'تم تعليق الوصول لخدمات الذكاء الاصطناعي بسبب تأخر الرسوم الشهرية. يرجى مراجعة الخزينة للسداد واستعادة الخدمة فوراً.',
          code: 'FINANCIAL_RESTRICTED',
          financialAccessStatus: aiAccess.effectiveStatus,
          requiresPayment: true
        });
      }
    }

    next();
  } catch (error) {
    // Phase 1.8 (SEC-10): revocation store unavailable -> fail closed with 503 (never treated as a valid session)
    if ((error as any)?.code === 'SESSION_STORE_UNAVAILABLE') {
      return res.status(503).json({ message: 'Authentication temporarily unavailable. Please retry shortly.', code: 'SESSION_STORE_UNAVAILABLE' });
    }
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};
