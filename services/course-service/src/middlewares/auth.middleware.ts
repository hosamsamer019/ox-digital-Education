import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { isSessionRevokedForUser, isTokenBlocklisted } from '@shared/utils';
import { verifyVideoTicket } from '../services/videoToken.service.js';

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    role: string;
    email: string;
    institutionId?: string | null;
    branchId?: string | null;
    isPrimaryManager?: boolean;
    mustChangePassword?: boolean;
    financialAccessStatus?: string | null;
    isGuest?: boolean;
    guestAssessmentId?: string;
    isExternalStudent?: boolean;
    assessmentId?: string;
    externalSessionId?: string;
    /** Phase 1.8 (SEC-04): set ONLY by the video-ticket branch; controllers require it on stream/HLS routes */
    purpose?: 'video-stream';
    lessonId?: string;
  };
}

/**
 * Phase 1.8 (SEC-04): Exact, case-insensitive classification of video streaming routes.
 * Express routing is case-insensitive by default, so `/lessons/:id/STREAM` and `/HlS` reach the same
 * handlers as lowercase paths. Classification therefore MUST be case-insensitive as well.
 * Returns `{ lessonId }` for streaming endpoints, `null` for normal API endpoints, or `'invalid'` for
 * malformed / double-encoded / backslash paths (rejected with 400).
 */
export const classifyStreamingPath = (rawUrl: string): { lessonId: string } | null | 'invalid' => {
  const rawPathname = (rawUrl || '').split('?')[0].split('#')[0];
  let pathname: string;
  try {
    pathname = decodeURIComponent(rawPathname);
  } catch {
    return 'invalid';
  }
  // Reject residual percent-encoding (double-encoded input such as %252f) and backslashes / NUL bytes
  if (/%[0-9a-f]{2}/i.test(pathname) || pathname.includes('\\') || pathname.includes('\0')) {
    return 'invalid';
  }
  const match = pathname.match(/\/lessons\/([a-zA-Z0-9_-]+)\/(stream|hls)(\/|$)/i);
  return match ? { lessonId: match[1] } : null;
};

export const verifyToken = async (req: AuthRequest, res: Response, next: NextFunction) => {
  // SEC-04: Decode and parse ONLY pathname (never query string!) using an anchored route pattern
  // so neither `?x=/stream&token=` nor URL-encoded `%2f` variations can spoof or bypass streaming auth
  const rawUrl = req.originalUrl || req.path || '';
  const classification = classifyStreamingPath(rawUrl);
  if (classification === 'invalid') {
    return res.status(400).json({ message: 'Malformed request path' });
  }
  const isStreamingEndpoint = classification !== null;
  const requestedLessonId = classification ? classification.lessonId : undefined;

  const authHeader = req.headers.authorization;
  const bearerToken = authHeader && authHeader.split(' ')[1];
  // SEC-04: Query-string ?token= is ONLY permitted on anchored video stream/HLS endpoints
  const queryToken = isStreamingEndpoint ? (req.query?.token as string | undefined) : undefined;
  const token = bearerToken || queryToken;

  if (!token) {
    return res.status(401).json({ message: 'Authentication token required' });
  }

  try {
    // SEC-04: Streaming endpoints STRICTLY require a dedicated video-stream ticket (ordinary API Bearer JWTs are rejected)
    if (isStreamingEndpoint && requestedLessonId) {
      const videoTicket = verifyVideoTicket(token, requestedLessonId);
      if (!videoTicket) {
        return res.status(401).json({ message: 'Invalid or expired video stream ticket', code: 'INVALID_VIDEO_TICKET' });
      }
      const streamUserId = videoTicket.userId;
      if (!streamUserId) {
        return res.status(401).json({ message: 'Unauthorized: Video stream ticket missing user ID' });
      }
      if (await isSessionRevokedForUser(streamUserId, videoTicket.iat)) {
        return res.status(401).json({ message: 'Session has been revoked', code: 'SESSION_REVOKED' });
      }
      const { verifyAuthoritativeAccountState } = await import('@smartmath/database');
      const streamAuth = await verifyAuthoritativeAccountState(streamUserId);
      if (!streamAuth.success || !streamAuth.user) {
        return res.status(streamAuth.status || 401).json({
          message: streamAuth.message || 'Unauthorized: Account is inactive or deleted',
          code: streamAuth.code || 'ACCOUNT_INACTIVE'
        });
      }
      // SEC-04 / SEC-08: Enforce mustChangePassword consistently on video streaming endpoints
      if (streamAuth.user.mustChangePassword) {
        return res.status(403).json({
          message: 'Forbidden: Temporary password must be replaced before accessing application resources.',
          code: 'PASSWORD_CHANGE_REQUIRED'
        });
      }
      req.user = {
        userId: streamAuth.user.id,
        role: streamAuth.user.role,
        email: streamAuth.user.email,
        institutionId: streamAuth.user.institutionId,
        branchId: streamAuth.user.branchId,
        isPrimaryManager: streamAuth.user.isPrimaryManager,
        mustChangePassword: false,
        financialAccessStatus: streamAuth.user.financialAccessStatus,
        purpose: 'video-stream',
        lessonId: videoTicket.lessonId,
      };
      return next();
    }

    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured');
    const decoded = jwt.verify(token, process.env.JWT_SECRET) as any;

    // SEC-04: Strictly reject any video-stream ticket on normal API endpoints
    if (decoded.purpose === 'video-stream' || decoded.type === 'video-ticket') {
      return res.status(403).json({ message: 'Forbidden: Video stream ticket cannot be used for standard API requests.' });
    }

    // Phase 1.8 (SEC-04): never let a client-supplied JWT claim masquerade as a verified video ticket
    if (decoded && typeof decoded === 'object') {
      delete decoded.purpose;
      delete decoded.lessonId;
    }
    req.user = decoded;

    // Enforce guest access scope (Phase 1.8 adversarial fix: check pathname segments ONLY — never query string!)
    if (decoded.isGuest && decoded.guestAssessmentId) {
      const cleanPath = (req.originalUrl || req.path || '').split('?')[0].split('#')[0];
      const pathSegments = cleanPath.split('/').filter(Boolean);
      const isAssessmentsEndpoint = req.baseUrl === '/api/assessments' || cleanPath.startsWith('/api/assessments');
      const isExamsEndpoint = req.baseUrl === '/api/exams' || cleanPath.startsWith('/api/exams');
      const targetId = String(decoded.guestAssessmentId);
      const isMatchingAssessment = Boolean(targetId) && (
        req.params?.id === targetId ||
        req.params?.assessmentId === targetId ||
        pathSegments.includes(targetId)
      );
      
      if ((!isAssessmentsEndpoint && !isExamsEndpoint) || !isMatchingAssessment) {
        return res.status(403).json({ message: 'Forbidden: Guest accounts have strictly scoped exam access.' });
      }
    }

    // Enforce external student access scope (pathname segments ONLY — never query string!)
    if (decoded.isExternalStudent) {
      const cleanPath = (req.originalUrl || req.path || '').split('?')[0].split('#')[0];
      const pathSegments = cleanPath.split('/').filter(Boolean);
      const isAssessmentsEndpoint = req.baseUrl === '/api/assessments' || cleanPath.startsWith('/api/assessments');
      const isExamsEndpoint = req.baseUrl === '/api/exams' || cleanPath.startsWith('/api/exams');
      const targetId = String(decoded.assessmentId || decoded.guestAssessmentId || '');
      const isMatchingAssessment = Boolean(targetId) && (
        req.params?.id === targetId ||
        req.params?.assessmentId === targetId ||
        pathSegments.includes(targetId)
      );
      
      if ((!isAssessmentsEndpoint && !isExamsEndpoint) || !isMatchingAssessment) {
        return res.status(403).json({ message: 'Forbidden: External student accounts have strictly scoped exam access.' });
      }
    }

    // Phase 5.2.3: Authoritative Database Account State Verification for standard registered users (Fail-Closed)
    if (!decoded.isGuest && !decoded.isExternalStudent) {
      const userId = decoded.userId || decoded.id;
      if (!userId) {
        return res.status(401).json({
          message: 'Unauthorized: Invalid token payload, missing user ID',
          code: 'UNAUTHORIZED_NO_USER_ID'
        });
      }
      if (decoded.jti && typeof isTokenBlocklisted === 'function' && await isTokenBlocklisted(decoded.jti)) {
        return res.status(401).json({ message: 'Session has been revoked. Please log in again.', code: 'SESSION_REVOKED' });
      }
      if (await isSessionRevokedForUser(userId, decoded.iat)) {
        return res.status(401).json({
          message: 'Session has been revoked. Please log in again.',
          code: 'SESSION_REVOKED'
        });
      }

      const { verifyAuthoritativeAccountState } = await import('@smartmath/database');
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
        mustChangePassword: dbUser.mustChangePassword,
        financialAccessStatus: dbUser.financialAccessStatus
      };

      if (dbUser.mustChangePassword) {
        return res.status(403).json({
          message: 'Forbidden: Temporary password must be replaced before accessing application resources.',
          code: 'PASSWORD_CHANGE_REQUIRED'
        });
      }

      // Teacher-scoped financial access: do NOT globally block a student who still has
      // at least one eligible active teacher relationship. Course/lesson/video routes enforce
      // exact per-teacher access via checkUserEnrollment(). Block here only when the student
      // has NO eligible active teacher links and is restricted/locked across all links or account-level.
      if (dbUser.role === 'CENTER_STUDENT' || dbUser.role === 'ONLINE_STUDENT') {
        const { db } = await import('@smartmath/database');
        const teacherLinks = await db.studentTeacher.findMany({
          where: { studentId: dbUser.id, status: 'ACTIVE' },
          select: { accessStatus: true, exceptionActiveUntil: true }
        });

        const now = new Date();
        const hasAnyEligibleTeacher = teacherLinks.some((link) => {
          const st = (link.accessStatus || '').toUpperCase();
          if (st === 'ACTIVE' || st === 'GRACE_PERIOD') return true;
          if (link.exceptionActiveUntil && new Date(link.exceptionActiveUntil) > now) return true;
          return false;
        });

        const normFin = (dbUser.financialAccessStatus || '').toUpperCase();
        const isGloballyBlocked =
          (teacherLinks.length > 0 && !hasAnyEligibleTeacher) ||
          (teacherLinks.length === 0 && (normFin === 'RESTRICTED' || normFin === 'LOCKED'));

        if (isGloballyBlocked) {
          const effectiveStatus = normFin === 'LOCKED' || teacherLinks.some(l => (l.accessStatus || '').toUpperCase() === 'LOCKED')
            ? 'LOCKED'
            : 'RESTRICTED';
          return res.status(403).json({
            message: 'تم تعليق الوصول التعليمي بسبب تأخر الرسوم الشهرية. يرجى مراجعة الخزينة لسداد الرسوم المستحقة واستعادة الخدمة فوراً.',
            code: 'FINANCIAL_RESTRICTED',
            financialAccessStatus: effectiveStatus,
            requiresPayment: true
          });
        }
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

export const checkRole = (roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const userRole = (req.user?.role || '').toLowerCase();
    const allowedRoles = roles.map(r => r.toLowerCase());
    const expandedAllowed = allowedRoles.includes('admin') && !allowedRoles.includes('primary_manager')
      ? [...allowedRoles, 'primary_manager']
      : allowedRoles;

    if (!req.user || !userRole || !expandedAllowed.includes(userRole)) {
      return res.status(403).json({ message: 'Permission denied. Insufficient role.' });
    }
    if ((userRole === 'admin' || userRole === 'primary_manager') && (req.user as any).isPrimaryManager !== true) {
      return res.status(403).json({ message: 'Permission denied. Canonical Primary Manager required.' });
    }
    next();
  };
};
