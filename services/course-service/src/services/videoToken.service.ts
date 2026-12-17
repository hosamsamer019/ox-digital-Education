import jwt from 'jsonwebtoken';
import crypto from 'crypto';

interface VideoTicketPayload {
  userId: string;
  lessonId: string;
  purpose: 'video-stream';
  type: 'video-ticket';
  role?: string;
  institutionId?: string | null;
}

/**
 * SEC-04: Dedicated signing secret strictly separated from JWT_SECRET.
 * - Production: requires VIDEO_TOKEN_SECRET explicitly (fail-closed).
 * - Non-production: uses VIDEO_TOKEN_SECRET if set, otherwise derives a domain-separated
 *   HMAC key so video tickets can NEVER verify against JWT_SECRET in any service.
 */
function resolveVideoTicketSecret(): string {
  const dedicated = process.env.VIDEO_TOKEN_SECRET?.trim();
  const apiJwtSecret = process.env.JWT_SECRET?.trim();
  if (dedicated && dedicated.length >= 16) {
    // SEC-04: Reject misconfiguration where VIDEO_TOKEN_SECRET equals JWT_SECRET
    if (apiJwtSecret && dedicated === apiJwtSecret) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('VIDEO_TOKEN_SECRET must be distinct from JWT_SECRET in production');
      }
      return crypto
        .createHmac('sha256', dedicated)
        .update('ox-digital:video-stream-ticket:v1')
        .digest('hex');
    }
    return dedicated;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('VIDEO_TOKEN_SECRET is required in production for video stream tickets');
  }
  if (!apiJwtSecret) {
    throw new Error('VIDEO_TOKEN_SECRET (or JWT_SECRET for local derivation) is not configured');
  }
  return crypto
    .createHmac('sha256', apiJwtSecret)
    .update('ox-digital:video-stream-ticket:v1')
    .digest('hex');
}

export function generateVideoTicket(params: {
  userId: string;
  lessonId: string;
  role?: string;
  institutionId?: string | null;
  expiresInSeconds?: number;
}): string {
  const secret = resolveVideoTicketSecret();

  const payload: VideoTicketPayload = {
    userId: params.userId,
    lessonId: params.lessonId,
    purpose: 'video-stream',
    type: 'video-ticket',
    ...(params.role && { role: params.role }),
    ...(params.institutionId !== undefined && { institutionId: params.institutionId })
  };

  return jwt.sign(payload, secret, {
    expiresIn: params.expiresInSeconds !== undefined ? params.expiresInSeconds : 14400, // 4 hours viewing session ticket
  });
}

export function verifyVideoTicket(
  ticket: string,
  expectedLessonId: string
): { userId: string; lessonId: string; role?: string; institutionId?: string | null; iat?: number } | null {
  if (!ticket || !expectedLessonId) return null;

  let secret: string;
  try {
    secret = resolveVideoTicketSecret();
  } catch {
    return null;
  }

  try {
    const decoded = jwt.verify(ticket, secret) as any;
    if (decoded.purpose !== 'video-stream' || decoded.type !== 'video-ticket') {
      return null;
    }
    if (decoded.lessonId !== expectedLessonId) {
      return null;
    }
    return {
      userId: decoded.userId,
      lessonId: decoded.lessonId,
      role: decoded.role,
      institutionId: decoded.institutionId,
      iat: typeof decoded.iat === 'number' ? decoded.iat : undefined
    };
  } catch (err) {
    return null;
  }
}
