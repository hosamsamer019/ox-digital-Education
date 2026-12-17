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

export const verifyToken = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Authentication token required' });
  }

  try {
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured');
    const decoded = jwt.verify(token, process.env.JWT_SECRET) as any;

    // SEC-04: Reject video-stream tickets or non-session token purposes on API endpoints
    if (decoded.purpose === 'video-stream' || decoded.type === 'video-ticket') {
      return res.status(401).json({ message: 'Invalid token purpose for API access', code: 'INVALID_TOKEN_PURPOSE' });
    }
    
    if (decoded.isGuest || decoded.isExternalStudent || decoded.role === 'EXTERNAL_STUDENT') {
      return res.status(403).json({ message: 'Forbidden: External students have strictly scoped exam access.' });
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
      mustChangePassword: dbUser.mustChangePassword
    };

    // Fail-Closed First-Login Enforcement
    if (dbUser.mustChangePassword) {
      return res.status(403).json({
        message: 'Forbidden: Temporary password must be replaced before accessing application resources.',
        code: 'PASSWORD_CHANGE_REQUIRED'
      });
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
    const userRole = req.user?.role?.toLowerCase();
    const allowedRoles = roles.map(r => r.toLowerCase());
    if (!req.user || !userRole || !allowedRoles.includes(userRole)) {
      return res.status(403).json({ message: 'Permission denied. Insufficient role.' });
    }
    // SEC-01: Canonical Primary Manager authority required for ADMIN analytics endpoints
    if ((userRole === 'admin' || userRole === 'primary_manager') && req.user.isPrimaryManager !== true) {
      return res.status(403).json({ message: 'Permission denied. Primary Manager authority required.' });
    }
    next();
  };
};
