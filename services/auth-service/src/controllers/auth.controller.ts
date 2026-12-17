import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { z } from 'zod';
import { db } from '../../../../packages/database/src/index.js';
import { sendEmail, buildPasswordResetEmail } from '../services/email.service.js';
import { isValidAcademicProfile, blocklistToken, isTokenBlocklisted, claimTokenJtiOnce, assertSessionStoreAvailable, isSessionStoreUnavailableError, setPasswordResetToken, getPasswordResetEmail, deletePasswordResetToken, revokeAllUserSessions, isSessionRevokedForUser } from '@shared/utils';

export const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(['ONLINE_STUDENT', 'CENTER_STUDENT', 'TEACHER', 'ADMIN', 'PARENT', 'ACCOUNTANT', 'PRIMARY_MANAGER']),
  country: z.string().optional(),
  educationLevel: z.string().optional(),
  gradeLevel: z.string().optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
  role: z.enum(['ONLINE_STUDENT', 'CENTER_STUDENT', 'TEACHER', 'ADMIN', 'PARENT', 'ACCOUNTANT', 'PRIMARY_MANAGER'])
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'كلمة المرور الحالية مطلوبة'),
  newPassword: z.string().min(6, 'كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف')
});

/**
 * Authoritative financial status resolution for auth responses (DEF-AUDIT-005).
 * Enforces fail-closed semantics:
 * - ACTIVE, GRACE_PERIOD, RESTRICTED, LOCKED are returned when explicitly present.
 * - Missing (null, undefined, empty) or unrecognized/corrupted values fail closed to LOCKED.
 */
export function resolveAuthFinancialStatus(status?: string | null): 'ACTIVE' | 'GRACE_PERIOD' | 'LOCKED' | 'RESTRICTED' {
  if (!status) return 'LOCKED';
  const norm = String(status).trim().toUpperCase();
  if (norm === 'ACTIVE') return 'ACTIVE';
  if (norm === 'GRACE_PERIOD') return 'GRACE_PERIOD';
  if (norm === 'RESTRICTED') return 'RESTRICTED';
  if (norm === 'LOCKED') return 'LOCKED';
  return 'LOCKED'; // fail-closed for unknown/corrupted values
}


export const register = async (req: Request, res: Response) => {
  return res.status(403).json({ 
    message: 'Public registration is disabled. Please contact an administrator to create an account.' 
  });
};

export const login = async (req: Request, res: Response) => {
  try {
    const validatedData = req.body as any;

    if (!validatedData.email || !validatedData.password || !validatedData.role) {
      return res.status(401).json({ 
        message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' 
      });
    }

    const email = String(validatedData.email).trim();
    const requestedRole = validatedData.role;

    let user: any = null;

    if (requestedRole === 'PRIMARY_MANAGER') {
      // The user selected the Manager option on the portal.
      // Under the client-approved unified administrator architecture:
      // - The single canonical center administrator is stored with role: 'ADMIN', isPrimaryManager: true, and valid institutionId.
      // - Only the verified canonical administrator (role === 'ADMIN', isPrimaryManager === true, and valid institutionId) is authorized.
      // - Legacy/test accounts with only role === 'PRIMARY_MANAGER' are strictly barred from alternative canonical manager logins.
      // - Arbitrary ADMIN accounts without isPrimaryManager: true or without institution linkage are also rejected.
      const candidateUser = await db.user.findFirst({
        where: { email }
      });

      if (
        candidateUser &&
        candidateUser.role === 'ADMIN' &&
        candidateUser.isPrimaryManager === true &&
        Boolean(candidateUser.institutionId)
      ) {
        user = candidateUser;
      } else {
        return res.status(401).json({ 
          message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' 
        });
      }
    } else {
      user = await db.user.findFirst({
        where: {
          email,
          role: requestedRole as any
        }
      });
    }
    if (!user) {
      return res.status(401).json({ 
        message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
      });
    }

    if ((user as any).deletedAt) {
      return res.status(401).json({ message: 'الحساب معطل أو محذوف' });
    }

    const isPasswordValid = await bcrypt.compare(validatedData.password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
    }

    if (!process.env.JWT_SECRET || !process.env.REFRESH_TOKEN_SECRET) {
      throw new Error('FATAL ERROR: JWT_SECRET or REFRESH_TOKEN_SECRET is not defined');
    }

    // Short-lived access token (15 minutes) with unique JTI for per-session logout revocation (Phase 1.13 M4)
    const accessJti = crypto.randomUUID();
    const token = jwt.sign(
      { 
        userId: user.id, 
        jti: accessJti,
        role: user.role, 
        email: user.email, 
        institutionId: user.institutionId, 
        branchId: user.branchId,
        isPrimaryManager: Boolean(user.isPrimaryManager),
        mustChangePassword: Boolean((user as any).mustChangePassword)
      },
      process.env.JWT_SECRET,
      { expiresIn: '15m' }
    );

    const jti = crypto.randomUUID();
    const refreshToken = jwt.sign(
      { userId: user.id, jti },
      process.env.REFRESH_TOKEN_SECRET,
      { expiresIn: '7d' }
    );

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({
      token,
      mustChangePassword: Boolean((user as any).mustChangePassword),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        institutionId: user.institutionId,
        branchId: user.branchId,
        isPrimaryManager: Boolean(user.isPrimaryManager),
        mustChangePassword: Boolean((user as any).mustChangePassword),
        financialAccessStatus: resolveAuthFinancialStatus((user as any).financialAccessStatus),
        academicLevel: user.academicLevel,
        country: user.country,
        educationLevel: user.educationLevel,
        gradeLevel: user.gradeLevel,
        language: user.language,
        theme: user.theme || 'default'
      }
    });
  } catch (error: any) {
    console.error('🔥 CRITICAL LOGIN ERROR:', error.message);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const getMe = async (req: any, res: Response) => {
  try {
    const user = await db.user.findUnique({
      where: { id: req.user?.userId },
      select: { 
        id: true, 
        name: true, 
        email: true, 
        role: true, 
        institutionId: true, 
        branchId: true, 
        isPrimaryManager: true, 
        mustChangePassword: true, 
        financialAccessStatus: true, 
        academicLevel: true, 
        country: true, 
        educationLevel: true, 
        gradeLevel: true, 
        language: true, 
        phone: true, 
        theme: true,
        branch: {
          select: { id: true, name: true, code: true, isOnline: true }
        }
      }
    });
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      ...user,
      role: user.role,
      mustChangePassword: Boolean((user as any).mustChangePassword),
      financialAccessStatus: resolveAuthFinancialStatus((user as any).financialAccessStatus)
    });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const logout = async (req: Request, res: Response) => {
  try {
    const token = req.cookies?.refreshToken;
    const legacyUsersToRevoke = new Set<string>();
    if (token && process.env.REFRESH_TOKEN_SECRET) {
      let decoded: any = null;
      try {
        decoded = jwt.verify(token, process.env.REFRESH_TOKEN_SECRET);
      } catch {
        // Token already invalid or expired — no revocation needed
      }
      // Phase 1.10 (SEC-10): NEVER swallow SessionStoreUnavailableError; fail closed with 503
      if (decoded?.jti) {
        const remainingSecs = Math.max(60, Math.floor(((decoded.exp || 0) * 1000 - Date.now()) / 1000));
        await blocklistToken(decoded.jti, remainingSecs);
      }
    }
    // Phase 1.13 (M4): Blocklist the exact logged-out access token's JTI (avoiding same-second relogin race & multi-device blast);
    // fall back to user-level revocation ONLY for legacy access tokens lacking a jti.
    const accessToken = req.headers?.authorization?.split(' ')[1] || req.cookies?.token;
    if (accessToken && process.env.JWT_SECRET) {
      let decodedAccess: any = null;
      try {
        decodedAccess = jwt.verify(accessToken, process.env.JWT_SECRET);
      } catch {
        // Access token already expired/invalid
      }
      if (decodedAccess?.jti) {
        const remainingSecs = Math.max(60, Math.floor(((decodedAccess.exp || 0) * 1000 - Date.now()) / 1000));
        await blocklistToken(decodedAccess.jti, remainingSecs);
      } else {
        const accessUserId = decodedAccess?.userId || decodedAccess?.id;
        if (accessUserId) {
          legacyUsersToRevoke.add(String(accessUserId));
        }
      }
    }
    for (const uid of legacyUsersToRevoke) {
      await revokeAllUserSessions(uid);
    }
    res.clearCookie('refreshToken');
    return res.json({ message: 'Logged out successfully' });
  } catch (err) {
    if (isSessionStoreUnavailableError(err)) {
      return res.status(503).json({
        message: 'Session revocation service is temporarily unavailable. Please retry logout.',
        code: 'SESSION_STORE_UNAVAILABLE'
      });
    }
    console.error('Logout token blocklist error:', err);
    return res.status(500).json({ message: 'Failed to complete logout' });
  }
};

export const refreshToken = async (req: Request, res: Response) => {
  try {
    const token = req.cookies?.refreshToken;
    if (!token) return res.status(401).json({ message: 'Invalid refresh token' });

    if (!process.env.JWT_SECRET || !process.env.REFRESH_TOKEN_SECRET) {
      throw new Error('FATAL ERROR: Secrets not defined');
    }

    const decoded: any = jwt.verify(token, process.env.REFRESH_TOKEN_SECRET);
    // Phase 1.10 adversarial fix: require both userId AND jti so missing jti can never bypass atomic rotation
    if (!decoded?.userId || !decoded?.jti) return res.status(401).json({ message: 'Invalid refresh token' });

    // SEC-10: Reject refresh tokens issued before user-level session revocation (e.g., password reset)
    if (await isSessionRevokedForUser(decoded.userId, decoded.iat)) {
      res.clearCookie('refreshToken');
      return res.status(401).json({ message: 'Invalid refresh token' });
    }

    // Phase 1.10 (SEC-10): Atomically claim the refresh token JTI via SET NX EX before issuing a new token
    // so concurrent replay attempts with the same refresh token can NEVER both succeed.
    const remainingSecs = Math.max(60, Math.floor(((decoded.exp || 0) * 1000 - Date.now()) / 1000));
    const claimed = await claimTokenJtiOnce(decoded.jti, remainingSecs);
    if (!claimed) {
      res.clearCookie('refreshToken');
      return res.status(401).json({ message: 'Invalid refresh token' });
    }

    const user = await db.user.findUnique({ where: { id: decoded.userId } });
    // Uniform 401 message so callers cannot enumerate whether a user or session exists
    if (!user || (user as any).deletedAt) {
      res.clearCookie('refreshToken');
      return res.status(401).json({ message: 'Invalid refresh token' });
    }

    const newAccessJti = crypto.randomUUID();
    const newToken = jwt.sign(
      {
        userId: user.id,
        jti: newAccessJti,
        role: user.role,
        email: user.email,
        institutionId: (user as any).institutionId || null,
        branchId: (user as any).branchId || null,
        isPrimaryManager: Boolean((user as any).isPrimaryManager),
        mustChangePassword: Boolean((user as any).mustChangePassword)
      },
      process.env.JWT_SECRET as string,
      { expiresIn: '15m' }
    );

    const newJti = crypto.randomUUID();
    const newRefreshToken = jwt.sign(
      { userId: user.id, jti: newJti },
      process.env.REFRESH_TOKEN_SECRET,
      { expiresIn: '7d' }
    );

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    return res.json({ token: newToken, mustChangePassword: Boolean((user as any).mustChangePassword) });
  } catch (error) {
    // Phase 1.10 (SEC-10): Surface Redis outage explicitly as 503 fail-closed (never 401 or 200)
    if (isSessionStoreUnavailableError(error)) {
      return res.status(503).json({
        message: 'Authentication temporarily unavailable. Please retry shortly.',
        code: 'SESSION_STORE_UNAVAILABLE'
      });
    }
    return res.status(401).json({ message: 'Invalid refresh token' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PASSWORD RESET FLOW
// ─────────────────────────────────────────────────────────────────────────────

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);

    const user = await db.user.findUnique({ where: { email } });

    // Always respond 200 — prevents email enumeration attacks
    if (!user || (user as any).deletedAt) {
      return res.json({ message: 'If that email exists, a reset link has been sent.' });
    }

    // Generate cryptographically secure token
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    // Store token in Redis (or memory fallback) with 1 hour expiration
    await setPasswordResetToken(tokenHash, user.email, 3600);

    const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
    const resetUrl = `${CLIENT_URL}/reset-password?token=${rawToken}`;

    await sendEmail({
      to: user.email,
      subject: 'إعادة تعيين كلمة المرور - OX-DIGITAL Education',
      html: buildPasswordResetEmail(user.name, resetUrl)
    });

    res.json({ message: 'If that email exists, a reset link has been sent.' });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ errors: error.errors });
    }
    console.error('forgotPassword error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  try {
    const { token, password } = z.object({
      token: z.string().min(64),
      password: z.string().min(6)
    }).parse(req.body);

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const email = await getPasswordResetEmail(tokenHash);

    if (!email) {
      return res.status(400).json({ message: 'Reset token is invalid or has expired.' });
    }

    const user = await db.user.findUnique({ where: { email } });
    if (!user || (user as any).deletedAt) {
      await deletePasswordResetToken(tokenHash);
      return res.status(400).json({ message: 'Account is unavailable or deleted.' });
    }

    // Phase 1.10 (SEC-10): Pre-flight check that the revocation store is available BEFORE mutating PostgreSQL
    assertSessionStoreAvailable('password reset session revocation');

    const hashedPassword = await bcrypt.hash(password, 10);
    await db.user.update({
      where: { id: user.id },
      data: { password: hashedPassword, mustChangePassword: false } as any
    });

    // Invalidate the token after single use AND revoke all existing user sessions/refresh tokens (SEC-10)
    await deletePasswordResetToken(tokenHash);
    await revokeAllUserSessions(user.id);

    res.json({ message: 'Password reset successful. You can now log in.' });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ errors: error.errors });
    }
    if (isSessionStoreUnavailableError(error)) {
      return res.status(503).json({
        message: 'Session revocation service is temporarily unavailable. Please retry.',
        code: 'SESSION_STORE_UNAVAILABLE'
      });
    }
    console.error('resetPassword error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export function getSecureClientIp(req: Request): string {
  const remoteAddress = req.socket?.remoteAddress || '';
  const isLoopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remoteAddress);

  if (isLoopback) {
    const cfIp = req.headers['cf-connecting-ip'];
    if (cfIp && typeof cfIp === 'string') return cfIp;

    const realIp = req.headers['x-real-ip'];
    if (realIp && typeof realIp === 'string') return realIp;

    const forwardedFor = req.headers['x-forwarded-for'];
    if (forwardedFor && typeof forwardedFor === 'string') {
      const parts = forwardedFor.split(',');
      const clientIp = parts[0].trim();
      if (clientIp) return clientIp;
    }
  }

  return req.ip || remoteAddress || '127.0.0.1';
}

export const validateGuestExamCode = async (req: Request, res: Response) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2, 'الاسم يجب أن يكون ثنائياً على الأقل'),
      phone: z.string().trim().optional().nullable(),
      code: z.string().trim().optional(),
      examCode: z.string().trim().optional()
    }).refine(data => Boolean(data.code || data.examCode), {
      message: 'كود الدخول مطلوب'
    }).parse(req.body);

    const inputCode = (parsed.code || parsed.examCode || '').trim().toUpperCase();

    // Query Assessment by Exam Code
    const assessment = await db.assessment.findUnique({
      where: { examAccessCode: inputCode }
    });

    if (!assessment || !assessment.allowExternalStudents) {
      return res.status(404).json({ message: 'كود الدخول غير صحيح أو غير متاح حالياً للطلاب الخارجيين' });
    }

    const now = new Date();
    if (assessment.openAt && now < new Date(assessment.openAt)) {
      return res.status(400).json({
        message: 'الامتحان لم يبدأ بعد',
        code: 'ASSESSMENT_NOT_OPEN',
        openAt: assessment.openAt
      });
    }
    if (assessment.closeAt && now >= new Date(assessment.closeAt)) {
      return res.status(400).json({
        message: 'لقد انتهى وقت صلاحية كود الامتحان',
        code: 'ASSESSMENT_CLOSED',
        closeAt: assessment.closeAt
      });
    }
    if (assessment.status !== 'PUBLISHED') {
      return res.status(400).json({ message: 'هذا الامتحان غير متاح حالياً' });
    }

    const studentName = parsed.name.trim();
    const studentPhone = parsed.phone ? parsed.phone.trim() : null;

    // Check if external attempt already exists
    let attempt = await db.externalExamAttempt.findFirst({
      where: {
        assessmentId: assessment.id,
        studentName,
        phone: studentPhone
      }
    });

    if (attempt) {
      if (['SUBMITTED', 'GRADED', 'TIME_EXPIRED', 'CHEATING'].includes(attempt.status) || attempt.cheatingDetected) {
        return res.status(403).json({ message: 'لقد قمت بتسليم هذا الامتحان بالفعل' });
      }
    } else {
      // Create new external exam attempt
      const sessionUuid = crypto.randomUUID();
      attempt = await db.externalExamAttempt.create({
        data: {
          assessmentId: assessment.id,
          studentName,
          phone: studentPhone,
          accessSessionId: sessionUuid,
          status: 'STARTED',
          answers: []
        }
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not defined');
    }

    // Sign scoped Guest JWT
    const token = jwt.sign(
      { 
        isExternalStudent: true, 
        assessmentId: assessment.id, 
        externalSessionId: attempt.accessSessionId,
        role: 'EXTERNAL_STUDENT'
      },
      process.env.JWT_SECRET as string,
      { expiresIn: '3h' }
    );

    res.json({
      token,
      assessmentId: assessment.id,
      user: {
        id: 'external',
        name: attempt.studentName,
        email: 'external@example.com',
        role: 'EXTERNAL_STUDENT',
        isGuest: true
      }
    });

  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ errors: error.errors });
    }
    console.error('Guest validation error:', error);
    res.status(500).json({ message: 'حدث خطأ في معالجة طلبك، يرجى المحاولة مرة أخرى لاحقاً' });
  }
};

export const changePassword = async (req: any, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ message: 'غير مصرح لك بإجراء هذه العملية' });
    }

    const { currentPassword, newPassword } = req.body;

    const user = await db.user.findUnique({
      where: { id: userId }
    });

    if (!user) {
      return res.status(404).json({ message: 'المستخدم غير موجود' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'كلمة المرور الحالية غير صحيحة' });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ message: 'كلمة المرور الجديدة يجب أن تكون مختلفة عن كلمة المرور الحالية' });
    }

    // Phase 1.10 (SEC-10): Pre-flight check that the revocation store is available BEFORE mutating PostgreSQL
    assertSessionStoreAvailable('password change session revocation');

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    const updatedUser = await db.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        mustChangePassword: false
      }
    });

    // SEC-10: Revoke ALL prior sessions/refresh tokens across all devices before issuing fresh post-change token
    const revokedAtSec = await revokeAllUserSessions(updatedUser.id);
    const freshToken = jwt.sign(
      {
        userId: updatedUser.id,
        role: updatedUser.role,
        email: updatedUser.email,
        institutionId: (updatedUser as any).institutionId || null,
        branchId: (updatedUser as any).branchId || null,
        isPrimaryManager: Boolean((updatedUser as any).isPrimaryManager),
        mustChangePassword: false,
        iat: revokedAtSec + 1
      },
      process.env.JWT_SECRET as string,
      { expiresIn: '15m' }
    );

    // Invalidate refresh token session in Redis / JTI if present (never swallow SessionStoreUnavailableError)
    const cookieToken = req.cookies?.refreshToken;
    if (cookieToken && process.env.REFRESH_TOKEN_SECRET) {
      let decodedCookie: any = null;
      try {
        decodedCookie = jwt.verify(cookieToken, process.env.REFRESH_TOKEN_SECRET);
      } catch {
        // Token already invalid or expired
      }
      if (decodedCookie?.jti) {
        const remainingSecs = Math.max(60, Math.floor(((decodedCookie.exp || 0) * 1000 - Date.now()) / 1000));
        await blocklistToken(decodedCookie.jti, remainingSecs);
      }
    }

    res.clearCookie('refreshToken');

    return res.json({
      success: true,
      message: 'تم تغيير كلمة المرور بنجاح',
      token: freshToken,
      mustChangePassword: false,
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        mustChangePassword: false
      }
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ errors: error.errors });
    }
    if (isSessionStoreUnavailableError(error)) {
      return res.status(503).json({
        message: 'Session revocation service is temporarily unavailable. Please retry.',
        code: 'SESSION_STORE_UNAVAILABLE'
      });
    }
    console.error('changePassword error:', error);
    return res.status(500).json({ message: 'حدث خطأ في الخادم أثناء تغيير كلمة المرور' });
  }
};


export const verifyInvitationSchema = z.object({
  token: z.string().min(1, 'رمز الدعوة مطلوب')
});

export const acceptInvitationSchema = z.object({
  token: z.string().min(1, 'رمز الدعوة مطلوب'),
  password: z.string().min(8, 'كلمة المرور يجب أن لا تقل عن 8 أحرف'),
  name: z.string().min(2, 'الاسم مطلوب')
});

export const verifyInvitation = async (req: Request, res: Response) => {
  try {
    const { token } = verifyInvitationSchema.parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');

    const invitation = await (db as any).primaryManagerInvitation.findUnique({
      where: { tokenHash },
      include: {
        institution: {
          select: { id: true, name: true, code: true, status: true, primaryManagerId: true }
        }
      }
    });

    if (!invitation) {
      return res.status(404).json({ message: 'الدعوة غير موجودة أو غير صالحة' });
    }

    if (invitation.status === 'ACCEPTED') {
      return res.status(400).json({ message: 'تم استخدام هذه الدعوة مسبقاً' });
    }

    if (invitation.status === 'REVOKED') {
      return res.status(400).json({ message: 'تم إلغاء هذه الدعوة' });
    }

    if (new Date() > new Date(invitation.expiresAt)) {
      return res.status(400).json({ message: 'انتهت صلاحية هذه الدعوة' });
    }

    if (invitation.institution?.primaryManagerId) {
      return res.status(409).json({ message: 'تم تعيين مدير أساسي لهذه المؤسسة مسبقاً' });
    }

    return res.json({
      valid: true,
      email: invitation.email,
      institution: {
        id: invitation.institution.id,
        name: invitation.institution.name,
        code: invitation.institution.code
      }
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ errors: error.errors });
    }
    console.error('verifyInvitation error:', error);
    return res.status(500).json({ message: 'حدث خطأ في الخادم أثناء التحقق من الدعوة' });
  }
};

export const acceptInvitation = async (req: Request, res: Response) => {
  try {
    const { token, password, name } = acceptInvitationSchema.parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');

    const invitation = await (db as any).primaryManagerInvitation.findUnique({
      where: { tokenHash },
      include: {
        institution: true
      }
    });

    if (!invitation) {
      return res.status(404).json({ message: 'الدعوة غير موجودة أو غير صالحة' });
    }

    if (invitation.status !== 'PENDING' || new Date() > new Date(invitation.expiresAt)) {
      return res.status(400).json({ message: 'الدعوة غير صالحة أو منتهية الصلاحية' });
    }

    if (invitation.institution?.primaryManagerId) {
      return res.status(409).json({ message: 'تم تعيين مدير أساسي لهذه المؤسسة مسبقاً (OD-701)' });
    }

    // Safety guard: Super-Admin cannot be assigned as Primary Manager
    if (invitation.email.toLowerCase() === 'admin@edu.com') {
      return res.status(400).json({ message: 'حساب admin@edu.com مخصص كمسؤول منصة ولا يمكن تعيينه كمدير مؤسسة' });
    }

    // Safety guard: Authenticated user cannot claim another person's invitation
    const callingUser = (req as any).user;
    if (callingUser && callingUser.email && callingUser.email.toLowerCase() !== invitation.email.toLowerCase()) {
      return res.status(403).json({
        message: 'لا يمكنك تفعيل دعوة صادرة لبريد إلكتروني مختلف عن حسابك النشط',
        code: 'CROSS_ACCOUNT_INVITATION_FORBIDDEN'
      });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const now = new Date();

    // SEC-09: Atomic transaction with conditional updateMany to eliminate TOCTOU race
    // and assign canonical Primary Manager role (ADMIN + isPrimaryManager: true) accepted by login()
    let result: any;
    try {
      result = await db.$transaction(async (tx) => {
        // 1. Atomically consume PENDING, unexpired invitation first
        const invClaim = await (tx as any).primaryManagerInvitation.updateMany({
          where: {
            id: invitation.id,
            status: 'PENDING',
            expiresAt: { gt: now }
          },
          data: {
            status: 'ACCEPTED',
            acceptedAt: now
          }
        });
        if (!invClaim || invClaim.count !== 1) {
          throw new Error('INVITATION_ALREADY_CONSUMED');
        }

        // 2. Find or create user with canonical Primary Manager role (ADMIN + isPrimaryManager: true)
        let user = await tx.user.findUnique({
          where: { email: invitation.email.toLowerCase().trim() }
        });

        let wasExistingUser = false;
        if (user) {
          // SEC-09: NEVER overwrite an existing user belonging to another institution, an existing primary manager, or a deleted account
          if ((user as any).deletedAt) {
            throw new Error('EXISTING_USER_DELETED');
          }
          if (user.isPrimaryManager === true) {
            throw new Error('CROSS_INSTITUTION_USER_CONFLICT');
          }
          if (user.institutionId && user.institutionId !== invitation.institutionId) {
            throw new Error('CROSS_INSTITUTION_USER_CONFLICT');
          }
          wasExistingUser = true;
          user = await tx.user.update({
            where: { id: user.id },
            data: {
              name,
              password: hashedPassword,
              role: 'ADMIN' as any,
              isPrimaryManager: true,
              mustChangePassword: false,
              institutionId: invitation.institutionId
            } as any
          });
        } else {
          user = await tx.user.create({
            data: {
              email: invitation.email.toLowerCase().trim(),
              name,
              password: hashedPassword,
              role: 'ADMIN' as any,
              isPrimaryManager: true,
              mustChangePassword: false,
              institutionId: invitation.institutionId
            } as any
          });
        }

        // 3. Atomically bind institution primaryManagerId ONLY if still unassigned
        const instBind = await (tx as any).institution.updateMany({
          where: {
            id: invitation.institutionId,
            primaryManagerId: null
          },
          data: {
            primaryManagerId: user.id
          }
        });
        if (!instBind || instBind.count !== 1) {
          throw new Error('PRIMARY_MANAGER_ALREADY_ASSIGNED');
        }

        // 4. Record acceptedByUserId on the consumed invitation
        await (tx as any).primaryManagerInvitation.update({
          where: { id: invitation.id },
          data: { acceptedByUserId: user.id }
        });

        return { user, wasExistingUser };
      });
    } catch (txErr: any) {
      if (txErr?.message === 'INVITATION_ALREADY_CONSUMED') {
        return res.status(409).json({ message: 'الدعوة غير صالحة أو تم استخدامها مسبقاً' });
      }
      if (txErr?.message === 'PRIMARY_MANAGER_ALREADY_ASSIGNED') {
        return res.status(409).json({ message: 'تم تعيين مدير أساسي لهذه المؤسسة مسبقاً (OD-701)' });
      }
      if (txErr?.message === 'CROSS_INSTITUTION_USER_CONFLICT' || txErr?.message === 'EXISTING_USER_DELETED') {
        return res.status(409).json({
          message: 'لا يمكن ربط بريد إلكتروني مسجل مسبقاً لمؤسسة أخرى أو مدير أساسي حالي',
          code: 'CROSS_INSTITUTION_USER_CONFLICT'
        });
      }
      throw txErr;
    }

    const activatedUser = result.user;
    let tokenIatOverride: number | undefined;
    if (result.wasExistingUser) {
      const revokedAtSec = await revokeAllUserSessions(activatedUser.id);
      tokenIatOverride = revokedAtSec + 1;
    }

    // Generate JWT for newly activated primary manager
    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not configured');
    }

    const authToken = jwt.sign(
      {
        userId: activatedUser.id,
        role: activatedUser.role,
        email: activatedUser.email,
        institutionId: invitation.institutionId,
        branchId: null,
        isPrimaryManager: true,
        mustChangePassword: false,
        ...(tokenIatOverride ? { iat: tokenIatOverride } : {})
      },
      process.env.JWT_SECRET as string,
      { expiresIn: '15m' }
    );

    return res.status(200).json({
      success: true,
      message: 'تم تفعيل حساب المدير الأساسي بنجاح',
      token: authToken,
      user: {
        id: activatedUser.id,
        name: activatedUser.name,
        email: activatedUser.email,
        role: activatedUser.role,
        institutionId: invitation.institutionId,
        isPrimaryManager: true
      }
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ errors: error.errors });
    }
    console.error('acceptInvitation error:', error);
    return res.status(500).json({ message: 'حدث خطأ في الخادم أثناء تفعيل الحساب' });
  }
};
