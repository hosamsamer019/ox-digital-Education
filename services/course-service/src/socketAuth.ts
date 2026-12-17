import jwt from 'jsonwebtoken';
import type { Socket } from 'socket.io';
import { logger, isSessionRevokedForUser, isTokenBlocklisted } from '@shared/utils';
import { db } from '../../../packages/database/src/index.js';

/**
 * Phase 1.8: Socket.IO handshake authentication extracted into a testable module.
 * Applies the same session-state checks as the HTTP verifyToken middlewares:
 *  - rejects video tickets / guest / external tokens
 *  - rejects revoked sessions (SEC-10) and FAILS CLOSED when the revocation store is unavailable
 *  - authoritative DB account state (deleted / inactive) and mustChangePassword (SEC-08)
 *  - joins ONLY institution-scoped rooms derived from the authoritative DB user
 */
export const socketAuthMiddleware = async (socket: Socket, next: (err?: Error) => void) => {
  const token = (socket.handshake as any)?.auth?.token;
  if (!token) return next(new Error('Authentication error'));

  try {
    if (!process.env.JWT_SECRET) {
      return next(new Error('Authentication error'));
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET) as any;

    // SEC-04: Reject video-stream tickets and guest/external tokens on Socket.IO
    if (decoded.purpose === 'video-stream' || decoded.type === 'video-ticket') {
      return next(new Error('Authentication error: Invalid token purpose'));
    }
    if (decoded.isGuest || decoded.isExternalStudent || decoded.role === 'EXTERNAL_STUDENT') {
      return next(new Error('Authentication error: External accounts cannot connect to real-time sockets'));
    }

    const resolvedUserId = decoded.userId || decoded.id;
    if (!resolvedUserId) {
      return next(new Error('Authentication error: Missing user ID'));
    }

    // SEC-10: Reject revoked sessions (throws SessionStoreUnavailableError when Redis is required but down)
    if (decoded.jti && typeof isTokenBlocklisted === 'function' && await isTokenBlocklisted(decoded.jti)) {
      return next(new Error('Authentication error: Session revoked'));
    }
    if (await isSessionRevokedForUser(resolvedUserId, decoded.iat)) {
      return next(new Error('Authentication error: Session revoked'));
    }

    // SEC-08: Authoritative DB account state verification (fail-closed)
    const { verifyAuthoritativeAccountState } = await import('@smartmath/database');
    const authResult = await verifyAuthoritativeAccountState(resolvedUserId);
    if (!authResult.success || !authResult.user) {
      return next(new Error('Authentication error: Account inactive or deleted'));
    }

    const dbUser = authResult.user;

    // SEC-08: Enforce mustChangePassword on Socket.IO connections
    if (dbUser.mustChangePassword) {
      return next(new Error('Authentication error: Password change required'));
    }

    socket.data.user = {
      ...decoded,
      userId: dbUser.id,
      role: dbUser.role,
      email: dbUser.email,
      institutionId: dbUser.institutionId,
      branchId: dbUser.branchId,
      isPrimaryManager: dbUser.isPrimaryManager === true,
      mustChangePassword: false,
    };

    const userRole = (dbUser.role || '').toUpperCase();

    // Always join own user room for targeted individual notifications
    socket.join(`user:${dbUser.id}`);

    // SEC-08: Scoped Admin & Primary Manager namespace — requires authoritative isPrimaryManager === true and DB institutionId
    if ((userRole === 'ADMIN' || userRole === 'PRIMARY_MANAGER') && dbUser.isPrimaryManager === true) {
      if (dbUser.institutionId) {
        socket.join(`institution:${dbUser.institutionId}:admin`);
        if (dbUser.branchId) {
          socket.join(`branch:${dbUser.branchId}:admin`);
        }
      } else {
        logger.warn(`[Socket Security] User ${dbUser.id} (${userRole}) lacks institutionId; tenant admin room access denied.`);
      }
    }

    // Teacher namespace: strictly private teacher room + owned course rooms in same institution
    if (userRole === 'TEACHER') {
      socket.join(`teacher:${dbUser.id}`);
      if (dbUser.institutionId) {
        const courses = await db.course.findMany({
          where: { teacherId: dbUser.id, institutionId: dbUser.institutionId },
          select: { id: true }
        });
        courses.forEach((c: any) => socket.join(`course:${c.id}`));
      }
    }

    // Student & Parent namespace
    if (userRole.includes('STUDENT') || userRole === 'PARENT') {
      if (dbUser.institutionId) {
        const enrollments = await db.courseEnrollment.findMany({
          where: { studentId: dbUser.id, course: { institutionId: dbUser.institutionId } },
          select: { courseId: true }
        });
        enrollments.forEach((e: any) => socket.join(`course:${e.courseId}`));
      }
    }

    return next();
  } catch (err) {
    if ((err as any)?.code === 'SESSION_STORE_UNAVAILABLE') {
      return next(new Error('Authentication error: Session store unavailable'));
    }
    return next(new Error('Authentication error'));
  }
};
