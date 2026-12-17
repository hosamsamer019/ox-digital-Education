import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { isSessionRevokedForUser, isTokenBlocklisted } from '@shared/utils';

interface AuthRequest extends Request {
  user?: any;
}

export const verifyToken = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1] || req.cookies?.token;

  if (!token) {
    return res.status(401).json({ message: 'Access denied. No token provided.' });
  }

  try {
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured');
    const decoded = jwt.verify(token, process.env.JWT_SECRET) as any;

    // SEC-04: Reject video-stream tickets on normal API endpoints
    if (decoded.purpose === 'video-stream' || decoded.type === 'video-ticket') {
      return res.status(401).json({ message: 'Invalid token purpose for API access.', code: 'INVALID_TOKEN_PURPOSE' });
    }

    const userId = decoded.userId || decoded.id;
    if (!userId) {
      return res.status(401).json({ message: 'Invalid token payload.' });
    }

    // SEC-10 / Phase 1.13 (M4): Reject blocklisted access-token JTI (per-session logout) or user-level revocation
    if (decoded.jti && typeof isTokenBlocklisted === 'function' && await isTokenBlocklisted(decoded.jti)) {
      return res.status(401).json({ message: 'Session has been revoked. Please log in again.', code: 'SESSION_REVOKED' });
    }
    if (await isSessionRevokedForUser(userId, decoded.iat)) {
      return res.status(401).json({ message: 'Session has been revoked. Please log in again.', code: 'SESSION_REVOKED' });
    }

    // SEC-08: Authoritative DB account state verification (rejects deleted/disabled accounts)
    const { verifyAuthoritativeAccountState } = await import('@smartmath/database');
    const authResult = await verifyAuthoritativeAccountState(userId);
    if (!authResult.success || !authResult.user) {
      return res.status(authResult.status || 401).json({
        message: authResult.message || 'Account is unavailable.',
        code: authResult.code || 'ACCOUNT_UNAVAILABLE'
      });
    }

    const dbUser = authResult.user;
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
    next();
  } catch (error) {
    // Phase 1.8 (SEC-10): revocation store unavailable -> fail closed with 503 (never treated as a valid session)
    if ((error as any)?.code === 'SESSION_STORE_UNAVAILABLE') {
      return res.status(503).json({ message: 'Authentication temporarily unavailable. Please retry shortly.', code: 'SESSION_STORE_UNAVAILABLE' });
    }
    res.status(401).json({ message: 'Invalid token.' });
  }
};

export const checkRole = (roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Permission denied. Insufficient role.' });
    }
    next();
  };
};
