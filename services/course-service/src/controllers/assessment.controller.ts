import { Request, Response } from 'express';
import { db, AttemptStatus } from '../../../../packages/database/src/index.js';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { normalizeAnswer } from '../utils/answerNormalizer.js';
import { uploadBuffer, deleteFile, validateImageSignature } from '../services/storage.adapter.js';
import { validateMagicBytes } from '../middlewares/upload.middleware.js';
import { runTemporaryAssetCleanup } from '../jobs/assetCleanup.job.js';
import { logger } from '@shared/utils';

export function sanitizeQuestionsForStudent(questions: any[] | null | undefined): any[] {
  if (!Array.isArray(questions)) return [];
  return questions.map(q => {
    const {
      correct,
      correctAnswer,
      generationLogic,
      solutionSteps,
      solutionExplanation,
      explanation,
      validationStatus,
      imageStorageKey,
      imageAssetId,
      ...safeQuestion
    } = q;
    return safeQuestion;
  });
}

function getCallerInstitutionId(req: AuthRequest): string | null {
  const inst = (req as any).tenantContext?.institutionId || req.user?.institutionId;
  return typeof inst === 'string' && inst.trim() ? inst.trim() : null;
}

function isCanonicalPrimaryManager(req: AuthRequest): boolean {
  const role = (req.user?.role || '').toUpperCase();
  return (role === 'ADMIN' || role === 'PRIMARY_MANAGER') && req.user?.isPrimaryManager === true;
}

function resolveAssessmentInstitutionId(assessment: { course?: { institutionId?: string | null } | null; teacher?: { institutionId?: string | null } | null } | null | undefined): string | null {
  return assessment?.course?.institutionId || assessment?.teacher?.institutionId || null;
}

/**
 * Validates if the user is enrolled or authorized to access the course's assessment (institution-scoped, fail-closed)
 */
async function validateEnrollment(
  userId: string,
  role: string,
  courseId?: string,
  isGuest = false,
  assessmentId?: string,
  callerInstitutionId?: string | null,
  callerIsPrimaryManager = false,
  scopedTokenAssessmentId?: string | null
): Promise<string | null> {
  const upperRole = (role || '').toUpperCase();
  if ((isGuest || upperRole === 'EXTERNAL_STUDENT') && assessmentId) {
    // Phase 1.8 adversarial fix: external/guest token MUST match the exact requested assessmentId
    if (!scopedTokenAssessmentId || scopedTokenAssessmentId !== assessmentId) {
      return 'CROSS_ASSESSMENT_EXTERNAL_DENIED';
    }
    const assessment = await db.assessment.findUnique({ where: { id: assessmentId } });
    if (assessment?.allowExternalStudents) return null;
    return 'GUEST_NOT_ALLOWED';
  }
  if (!callerInstitutionId) {
    return 'MISSING_INSTITUTION_CONTEXT';
  }
  if (upperRole === 'ADMIN' || upperRole === 'PRIMARY_MANAGER') {
    if (!callerIsPrimaryManager) return 'PRIMARY_MANAGER_REQUIRED';
    if (!courseId) return 'MISSING_COURSE_CONTEXT';
    const course = await db.course.findUnique({ where: { id: courseId }, select: { institutionId: true } });
    if (!course || course.institutionId !== callerInstitutionId) return 'CROSS_INSTITUTION_DENIED';
    return null;
  }
  if (upperRole === 'TEACHER') {
    if (!courseId) return 'MISSING_COURSE_CONTEXT';
    const course = await db.course.findUnique({ where: { id: courseId }, select: { teacherId: true, institutionId: true } });
    if (course && course.teacherId === userId && course.institutionId === callerInstitutionId) return null;
    return 'NOT_TEACHER';
  }
  if (upperRole.includes('STUDENT')) {
    if (!courseId) return 'MISSING_COURSE_CONTEXT';
    const course = await db.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        institutionId: true,
        teacherId: true,
        price: true,
        status: true,
        deletedAt: true,
        country: true,
        educationLevel: true,
        gradeLevel: true,
        academicLevel: true,
      },
    });
    if (!course || course.institutionId !== callerInstitutionId) return 'CROSS_INSTITUTION_DENIED';
    if ((course.status && course.status !== 'PUBLISHED') || course.deletedAt) return 'COURSE_ARCHIVED_OR_NOT_PUBLISHED';

    const enrollment = await db.courseEnrollment.findUnique({
      where: { studentId_courseId: { studentId: userId, courseId } }
    });
    if (enrollment) return null;

    // Phase 2.6.1 (H-4): Free-course auto-enrollment MUST enforce academic eligibility & financial access
    if (course.price === 0 || !course.price) {
      const student = await db.user.findUnique({
        where: { id: userId },
        select: {
          country: true,
          educationLevel: true,
          gradeLevel: true,
          academicLevel: true,
          financialAccessStatus: true,
        },
      });
      if (!student) return 'STUDENT_NOT_FOUND';
      if (
        student.country && student.educationLevel && student.gradeLevel &&
        course.country && course.educationLevel && course.gradeLevel
      ) {
        if (
          student.country !== course.country ||
          student.educationLevel !== course.educationLevel ||
          student.gradeLevel !== course.gradeLevel
        ) {
          return 'ACADEMIC_LEVEL_MISMATCH';
        }
      } else if (student.academicLevel && course.academicLevel && student.academicLevel !== course.academicLevel) {
        return 'ACADEMIC_LEVEL_MISMATCH';
      }

      const teacherLink = course.teacherId
        ? await (db as any).studentTeacher.findUnique({
            where: { studentId_teacherId: { studentId: userId, teacherId: course.teacherId } },
            select: { status: true, accessStatus: true, exceptionActiveUntil: true },
          })
        : null;
      if (!isTeacherScopedStudentAccessAllowed(upperRole, student.financialAccessStatus, teacherLink)) {
        return 'FINANCIAL_RESTRICTED';
      }

      try {
        await db.courseEnrollment.create({
          data: { studentId: userId, courseId }
        });
        return null;
      } catch (e: any) {
        // Phase 1.12 (PAY-05): Fail closed on DB errors — only treat unique-constraint race (P2002) as already enrolled
        if (e?.code === 'P2002') {
          return null;
        }
        return 'ENROLLMENT_VERIFICATION_FAILED';
      }
    }

    return 'NOT_ENROLLED';
  }
  return 'STUDENT_ROLE_REQUIRED';
}

/**
 * GET /api/assessments
 */
import { isTeacherScopedStudentAccessAllowed } from '../utils/enrollment.js';

/**
 * Middleware: Enforces teacher-scoped financial access on student assessment routes.
 * Authoritatively resolves the assessment's teacherId from the database (never trusting client IDs).
 * A student locked under Teacher A is blocked from Teacher A's assessments while retaining access
 * to Teacher B's assessments if Teacher B's link is ACTIVE/GRACE_PERIOD or has a valid exception.
 */
export const enforceAssessmentTeacherFinancialAccess = async (
  req: AuthRequest,
  res: Response,
  next: any
) => {
  try {
    const role = (req.user?.role || '').toUpperCase();
    const isExternalOrGuest = !!(
      req.user?.isGuest ||
      req.user?.isExternalStudent ||
      role === 'EXTERNAL_STUDENT'
    );
    if (isExternalOrGuest) return next();

    if (role !== 'CENTER_STUDENT' && role !== 'ONLINE_STUDENT' && role !== 'STUDENT') {
      return next();
    }

    const studentId = req.user?.userId;
    const assessmentId = req.params?.id;
    if (!studentId || !assessmentId) {
      return res.status(401).json({ message: 'Unauthorized: Missing student or assessment identifier' });
    }

    const assessment = await db.assessment.findUnique({
      where: { id: assessmentId },
      select: {
        id: true,
        teacherId: true,
        course: { select: { institutionId: true } },
        teacher: { select: { institutionId: true } }
      }
    });
    if (!assessment) {
      return res.status(404).json({ message: 'Assessment not found' });
    }

    const assessmentInstitutionId = assessment.course?.institutionId || assessment.teacher?.institutionId || null;
    const userInstitutionId = getCallerInstitutionId(req);
    if (!assessmentInstitutionId || !userInstitutionId || assessmentInstitutionId !== userInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Cross-institution assessment access denied' });
    }

    const teacherLink = assessment.teacherId
      ? await db.studentTeacher.findUnique({
          where: {
            studentId_teacherId: {
              studentId,
              teacherId: assessment.teacherId
            }
          },
          select: {
            status: true,
            accessStatus: true,
            exceptionActiveUntil: true
          }
        })
      : null;

    const allowed = isTeacherScopedStudentAccessAllowed(
      role,
      req.user?.financialAccessStatus,
      teacherLink
    );

    if (!allowed) {
      return res.status(403).json({
        message: 'تم تعليق الوصول إلى تقييمات هذا المعلم بسبب تأخر الرسوم الشهرية. يرجى مراجعة الخزينة للسداد واستعادة الخدمة.',
        code: 'FINANCIAL_RESTRICTED',
        teacherId: assessment.teacherId,
        requiresPayment: true
      });
    }

    return next();
  } catch (error: any) {
    return res.status(500).json({ message: 'Failed to verify assessment financial access' });
  }
};

export const getAllAssessments = async (req: AuthRequest, res: Response) => {
  try {
    const callerInstitutionId = getCallerInstitutionId(req);
    if (!callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }

    const requesterRole = (req.user?.role || '').toUpperCase();
    const isPM = isCanonicalPrimaryManager(req);
    if ((requesterRole === 'ADMIN' || requesterRole === 'PRIMARY_MANAGER') && !isPM) {
      return res.status(403).json({ message: 'Forbidden: Canonical Primary Manager required' });
    }

    // Phase 1.8 (SEC-02), Phase 1.12 (PAY-05) & Phase 1.13 (M1): Explicitly allow ONLY canonical Primary Manager,
    // Teacher, and Student roles to list assessments (reject PARENT, ACCOUNTANT, and unknown roles with 403).
    const isStudentRequester =
      requesterRole === 'CENTER_STUDENT' || requesterRole === 'ONLINE_STUDENT' || requesterRole === 'STUDENT';
    if (!isPM && requesterRole !== 'TEACHER' && !isStudentRequester) {
      return res.status(403).json({ message: 'Forbidden: Role is not authorized to list assessments' });
    }
    const whereClause: any = {
      course: isStudentRequester
        ? {
            institutionId: callerInstitutionId,
            status: 'PUBLISHED',
            deletedAt: null,
            enrollments: { some: { studentId: req.user!.userId } },
          }
        : { institutionId: callerInstitutionId }
    };
    const { type, courseId } = req.query;
    
    if (type) whereClause.type = type;
    if (courseId) whereClause.courseId = courseId;
    
    if (requesterRole === 'TEACHER') {
      whereClause.teacherId = req.user!.userId;
    }

    let assessments = await db.assessment.findMany({
      where: whereClause,
      include: { _count: { select: { attempts: true } } },
      orderBy: { createdAt: 'desc' }
    });

    if (requesterRole === 'CENTER_STUDENT' || requesterRole === 'ONLINE_STUDENT' || requesterRole === 'STUDENT') {
      const teacherLinks = await db.studentTeacher.findMany({
        where: { studentId: req.user!.userId, status: 'ACTIVE' },
        select: { teacherId: true, status: true, accessStatus: true, exceptionActiveUntil: true }
      });
      const linkByTeacher = new Map(teacherLinks.map(l => [l.teacherId, l]));
      assessments = assessments.filter(a => {
        if (!a.teacherId) return true;
        return isTeacherScopedStudentAccessAllowed(
          requesterRole,
          req.user?.financialAccessStatus,
          linkByTeacher.get(a.teacherId) || null
        );
      });
    }

    // Only owning teachers or canonical Primary Managers receive unsanitized questions/answer keys and access config
    const canViewAnswerKeys = requesterRole === 'TEACHER' || isPM;
    const safeAssessments = canViewAnswerKeys
      ? assessments
      : assessments.map((a: any) => {
          const { examAccessCode: _code, allowedIps: _ips, ...safeRest } = a;
          return {
            ...safeRest,
            questions: sanitizeQuestionsForStudent(a.questions as any),
          };
        });

    res.json({ data: safeAssessments, total: safeAssessments.length });
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching assessments', error: error.message });
  }
};

/**
 * GET /api/assessments/:id
 */
export const getAssessment = async (req: AuthRequest, res: Response) => {
  try {
    const assessment = await db.assessment.findUnique({
      where: { id: req.params.id },
      include: {
        course: { select: { id: true, institutionId: true, teacherId: true } },
        teacher: { select: { institutionId: true } }
      }
    });
    if (!assessment) return res.status(404).json({ message: 'Assessment not found' });
    
    const isExternalOrGuest = !!(req.user?.isGuest || req.user?.isExternalStudent || req.user?.role === 'EXTERNAL_STUDENT');
    const callerInstitutionId = getCallerInstitutionId(req);
    const isPM = isCanonicalPrimaryManager(req);

    if (!isExternalOrGuest) {
      const assessmentInstId = resolveAssessmentInstitutionId(assessment);
      if (!callerInstitutionId || !assessmentInstId || assessmentInstId !== callerInstitutionId) {
        return res.status(403).json({ message: 'Forbidden: Cross-institution assessment access denied' });
      }
    }

    const authError = await validateEnrollment(
      req.user?.userId || 'external',
      req.user?.role || '',
      assessment.courseId,
      isExternalOrGuest,
      assessment.id,
      callerInstitutionId,
      isPM,
      req.user?.assessmentId || req.user?.guestAssessmentId || null
    );
    if (authError) return res.status(403).json({ message: 'Unauthorized access', code: authError });

    const requesterRole = (req.user?.role || '').toUpperCase();
    const canViewAnswerKeys = isPM || (requesterRole === 'TEACHER' && assessment.teacherId === req.user?.userId);
    if (!canViewAnswerKeys) {
      const { examAccessCode: _code, allowedIps: _ips, ...safeAssessment } = assessment as any;
      return res.json({
        ...safeAssessment,
        questions: sanitizeQuestionsForStudent(assessment.questions as any),
      });
    }

    res.json(assessment);
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching assessment', error: error.message });
  }
};

export function getSecureClientIp(req: any): string {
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

/**
 * POST /api/assessments/:id/start
 */
export const startAssessment = async (req: AuthRequest, res: Response) => {
  try {
    const assessmentId = req.params.id;
    const isExternal = req.user?.isExternalStudent;

    if (isExternal) {
      const attempt = await db.externalExamAttempt.findUnique({
        where: { accessSessionId: req.user?.externalSessionId }
      });
      if (!attempt) return res.status(404).json({ message: 'Attempt not found' });
      if (['SUBMITTED', 'GRADED', 'TIME_EXPIRED', 'CHEATING'].includes(attempt.status)) {
        return res.status(403).json({ message: 'تم التسليم — لا يمكن إعادة الدخول', code: 'ATTEMPT_ALREADY_FINISHED' });
      }

      const now = new Date();
      const assessment = await db.assessment.findUnique({ where: { id: assessmentId } });
      let expiresAt = attempt.expiresAt || assessment?.closeAt || null;
      if (!attempt.expiresAt && assessment?.durationMinutes) {
        const calculatedExpiresAt = new Date(now.getTime() + assessment.durationMinutes * 60000);
        if (!expiresAt || calculatedExpiresAt < expiresAt) {
          expiresAt = calculatedExpiresAt;
        }
      }

      const updated = await db.externalExamAttempt.update({
        where: { id: attempt.id },
        data: {
          status: attempt.status === 'STARTED' ? 'IN_PROGRESS' : attempt.status,
          ...(expiresAt ? { expiresAt } : {}),
          updatedAt: now
        }
      });
      return res.json({ attempt: updated, isNew: false });
    }

    const studentId = req.user!.userId;
    const callerInstitutionId = getCallerInstitutionId(req);
    if (!callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }

    const assessment = await db.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        course: { select: { id: true, institutionId: true, status: true, deletedAt: true } },
        teacher: { select: { institutionId: true } }
      }
    });
    if (!assessment) return res.status(404).json({ message: 'Assessment not found' });

    // Phase 1.10 (SEC-02): Verify institution ownership BEFORE checking course publication state
    // so cross-institution callers never learn whether a target course is published or archived.
    const assessmentInstId = resolveAssessmentInstitutionId(assessment);
    if (!assessmentInstId || assessmentInstId !== callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Cross-institution assessment access denied', code: 'CROSS_INSTITUTION_DENIED' });
    }

    // Enforce course lifecycle & archive protection (Phase II-C)
    if (assessment.course && (assessment.course.status !== 'PUBLISHED' || assessment.course.deletedAt !== null)) {
      return res.status(403).json({ message: 'لا يمكن بدء الاختبار لدورة مؤرشفة أو غير منشورة', code: 'COURSE_ARCHIVED_OR_NOT_PUBLISHED' });
    }

    const authError = await validateEnrollment(
      studentId,
      req.user!.role,
      assessment.courseId,
      req.user!.isGuest,
      assessment.id,
      getCallerInstitutionId(req),
      isCanonicalPrimaryManager(req),
      req.user?.assessmentId || req.user?.guestAssessmentId || null
    );
    if (authError) {
      let message = 'Unauthorized';
      if (authError === 'NOT_ENROLLED') message = 'Student is not enrolled in this assessment\'s course';
      if (authError === 'STUDENT_ROLE_REQUIRED') message = 'Student role is required';
      return res.status(403).json({ message, code: authError });
    }

    // Use Prisma transaction to prevent race conditions during start
    const result = await db.$transaction(async (tx) => {
      const now = new Date();

      if (assessment.openAt && now < assessment.openAt) {
        throw new Error('ASSESSMENT_NOT_OPEN');
      }
      if (assessment.closeAt && now >= assessment.closeAt) {
        throw new Error('ASSESSMENT_CLOSED');
      }

      // 1. Check if attempt already exists
      const existingAttempt = await tx.assessmentAttempt.findUnique({
        where: { studentId_assessmentId: { studentId, assessmentId } }
      });

      if (existingAttempt) {
        if (existingAttempt.status === 'SUBMITTED' || existingAttempt.status === 'GRADED' || existingAttempt.status === 'TIME_EXPIRED') {
          throw new Error('ATTEMPT_ALREADY_FINISHED');
        }
        return { attempt: existingAttempt, isNew: false };
      }

      // 2. Create the ONE attempt
      let expiresAt = assessment.closeAt ?? null;
      if (assessment.durationMinutes) {
        const calculatedExpiresAt = new Date(now.getTime() + assessment.durationMinutes * 60000);
        if (!expiresAt || calculatedExpiresAt < expiresAt) {
          expiresAt = calculatedExpiresAt;
        }
      }

      const clientIp = getSecureClientIp(req);
      const userAgent = req.headers['user-agent'] || null;

      const newAttempt = await tx.assessmentAttempt.create({
        data: {
          assessmentId,
          studentId,
          status: 'STARTED',
          startedAt: now,
          expiresAt,
          answers: [],
          ipAddress: clientIp,
          userAgent: userAgent
        }
      });
      return { attempt: newAttempt, isNew: true };
    }, { maxWait: 10000, timeout: 20000 });

    res.json(result);
  } catch (error: any) {
    if (error.message === 'ASSESSMENT_NOT_OPEN') return res.status(403).json({ message: 'الاختبار غير متاح حتى الآن', code: 'ASSESSMENT_NOT_OPEN' });
    if (error.message === 'ASSESSMENT_CLOSED') return res.status(403).json({ message: 'انتهى موعد التسليم', code: 'ASSESSMENT_CLOSED' });
    if (error.message === 'ATTEMPT_ALREADY_FINISHED') return res.status(403).json({ message: 'تم التسليم — لا يمكن إعادة الدخول', code: 'ATTEMPT_ALREADY_FINISHED' });
    if (error.message.startsWith('AUTH_ERROR:')) {
      const code = error.message.split(':')[1];
      let message = 'Unauthorized';
      if (code === 'NOT_ENROLLED') message = 'Student is not enrolled in this assessment\'s course';
      if (code === 'STUDENT_ROLE_REQUIRED') message = 'Student role is required';
      return res.status(403).json({ message, code });
    }
    
    // P2002 is Prisma's unique constraint violation code
    if (error.code === 'P2002') {
       const attempt = await db.assessmentAttempt.findUnique({ where: { studentId_assessmentId: { studentId: req.user!.userId, assessmentId: req.params.id } } });
       if (attempt?.status === 'SUBMITTED' || attempt?.status === 'GRADED' || attempt?.status === 'TIME_EXPIRED') {
         return res.status(403).json({ message: 'تم التسليم — لا يمكن إعادة الدخول', code: 'ATTEMPT_ALREADY_FINISHED' });
       }
       return res.json({ attempt, isNew: false });
    }

    res.status(500).json({ message: 'Error starting assessment', error: error.message });
  }
};

/**
 * PUT /api/assessments/:id/attempt/answers
 */
export const saveAnswers = async (req: AuthRequest, res: Response) => {
  try {
    const assessmentId = req.params.id;
    const { answers } = req.body;
    const isExternal = req.user?.isExternalStudent;

    let attempt: any;
    if (isExternal) {
      attempt = await db.externalExamAttempt.findUnique({
        where: { accessSessionId: req.user?.externalSessionId }
      });
    } else {
      const studentId = req.user!.userId;
      attempt = await db.assessmentAttempt.findUnique({
        where: { studentId_assessmentId: { studentId, assessmentId } }
      });
    }

    if (!attempt) return res.status(404).json({ message: 'Attempt not found' });
    if (['SUBMITTED', 'GRADED', 'TIME_EXPIRED', 'CHEATING'].includes(attempt.status) || attempt.cheatingDetected) {
      return res.status(403).json({ message: 'Cannot save, attempt already finished or terminated' });
    }

    const now = new Date();
    if (attempt.expiresAt && now >= attempt.expiresAt) {
      if (isExternal) {
        await db.externalExamAttempt.update({
          where: { id: attempt.id },
          data: { status: 'TIME_EXPIRED', submittedAt: now }
        });
      } else {
        await db.assessmentAttempt.update({
          where: { id: attempt.id },
          data: { status: 'TIME_EXPIRED', submittedAt: now }
        });
      }
      return res.status(403).json({ message: 'انتهى وقت المحاولة', code: 'EXAM_TIME_EXPIRED' });
    }

    // Phase 1.10 adversarial fix: conditional updateMany prevents a racing saveAnswers from reverting GRADED -> IN_PROGRESS
    let updated;
    if (isExternal) {
      const upd = await db.externalExamAttempt.updateMany({
        where: { id: attempt.id, status: { in: ['STARTED', 'IN_PROGRESS'] } },
        data: { answers, status: 'IN_PROGRESS', updatedAt: now }
      });
      if (!upd || upd.count !== 1) {
        return res.status(403).json({ message: 'Cannot save, attempt already finished or terminated' });
      }
      updated = { ...attempt, answers, status: 'IN_PROGRESS', updatedAt: now };
    } else {
      const upd = await db.assessmentAttempt.updateMany({
        where: { id: attempt.id, status: { in: ['STARTED', 'IN_PROGRESS'] } },
        data: { answers, status: 'IN_PROGRESS', updatedAt: now }
      });
      if (!upd || upd.count !== 1) {
        return res.status(403).json({ message: 'Cannot save, attempt already finished or terminated' });
      }
      updated = { ...attempt, answers, status: 'IN_PROGRESS', updatedAt: now };
    }

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ message: 'Error saving answers', error: error.message });
  }
};

/**
 * POST /api/assessments/:id/attempt/submit
 */
export const submitAssessment = async (req: AuthRequest, res: Response) => {
  try {
    const assessmentId = req.params.id;
    const { answers: finalAnswers } = req.body;
    const isExternal = req.user?.isExternalStudent;

    const result = await db.$transaction(async (tx) => {
      let attempt: any;
      if (isExternal) {
        await tx.$executeRaw`SELECT "id" FROM "ExternalExamAttempt" WHERE "accessSessionId" = ${req.user?.externalSessionId} FOR UPDATE`;
        attempt = await tx.externalExamAttempt.findUnique({
          where: { accessSessionId: req.user?.externalSessionId },
          include: { assessment: true }
        });
      } else {
        const studentId = req.user!.userId;
        await tx.$executeRaw`SELECT "id" FROM "AssessmentAttempt" WHERE "studentId" = ${studentId} AND "assessmentId" = ${assessmentId} FOR UPDATE`;
        attempt = await tx.assessmentAttempt.findUnique({
          where: { studentId_assessmentId: { studentId, assessmentId } },
          include: {
            assessment: {
              include: {
                course: { select: { institutionId: true } },
                teacher: { select: { institutionId: true } }
              }
            }
          }
        });
      }

      if (!attempt) throw new Error('Attempt not found');
      
      if (attempt.status === 'CHEATING' || attempt.cheatingDetected) {
        throw new Error('CHEATING_LOCKOUT');
      }
      // Idempotently return the existing finalized attempt (stripped of unsanitized assessment object!)
      if (['SUBMITTED', 'GRADED', 'TIME_EXPIRED'].includes(attempt.status)) {
        const { assessment: _stripped, ...safeExisting } = attempt;
        return safeExisting;
      }

      const now = new Date();

      // For external students: attempt.expiresAt is authoritative — no grace period.
      // For registered students: allow a 2-minute grace on closeAt for network latency.
      if (isExternal) {
        if (attempt.expiresAt && now > attempt.expiresAt) {
          // If already finished, return existing result idempotently
          if (['SUBMITTED', 'GRADED', 'TIME_EXPIRED', 'CHEATING'].includes(attempt.status)) {
            return attempt;
          }
          // Not yet finalized — auto-finalize as TIME_EXPIRED
          const autoResult = await tx.externalExamAttempt.update({
            where: { id: attempt.id },
            data: {
              status: 'TIME_EXPIRED',
              submittedAt: now,
              cheatingReason: 'AUTO_SUBMITTED_TIME_EXPIRED'
            }
          });
          return autoResult;
        }
      } else {
        // Phase 1.10 (SEC-02): Enforce server-side institution & expiry boundaries on registered student submission.
        // Reject submissions after attempt.expiresAt or assessment.closeAt — NEVER grade or overwrite late submissions.
        const callerInstitutionId = getCallerInstitutionId(req);
        const attemptInstId = attempt.assessment?.course?.institutionId || attempt.assessment?.teacher?.institutionId || null;
        if (callerInstitutionId && attemptInstId && attemptInstId !== callerInstitutionId) {
          throw new Error('CROSS_INSTITUTION_DENIED');
        }
        if (attempt.assessment.closeAt && now > attempt.assessment.closeAt) {
          throw new Error('ASSESSMENT_CLOSED');
        }
        if (attempt.expiresAt && now >= attempt.expiresAt) {
          // Phase 1.10 adversarial fix: return a sentinel so the TIME_EXPIRED update COMMITS
          // instead of rolling back on throw, then respond with 403 ASSESSMENT_EXPIRED outside the transaction.
          if (typeof tx.assessmentAttempt.updateMany === 'function') {
            await tx.assessmentAttempt.updateMany({
              where: { id: attempt.id, status: { in: ['STARTED', 'IN_PROGRESS'] } },
              data: { status: 'TIME_EXPIRED', submittedAt: now }
            });
          }
          return { __assessmentExpired: true };
        }
      }

      const status: AttemptStatus = 'GRADED';
      const answersToSave = finalAnswers || attempt.answers;

      // Grade strictly server-side from authoritative persisted assessment.questions (never client-supplied grade)
      let score = 0;
      let totalPoints = 0;
      const questions = attempt.assessment.questions as any[] || [];
      
      questions.forEach((q) => {
        const studentAns = (answersToSave as any[])?.find(a => String(a.questionId) === String(q.id));
        const rawStudentAnswer = studentAns?.answer ?? studentAns?.selectedOption ?? null;
        
        const normalizedStudentAnswer = normalizeAnswer(q, rawStudentAnswer);
        const normalizedCorrectAnswer = normalizeAnswer(q, q.correct !== undefined ? q.correct : q.correctAnswer);
        
        if (normalizedCorrectAnswer !== null && normalizedCorrectAnswer !== undefined) {
           const maxPts = q.points || 1;
           totalPoints += maxPts;
           
           if (normalizedStudentAnswer !== null && String(normalizedStudentAnswer) === String(normalizedCorrectAnswer)) {
             score += maxPts;
           }
        }
      });
      
      const percentage = totalPoints > 0 ? (score / totalPoints) * 100 : 0;

      // Phase 1.10 adversarial fix: NEVER leak unsanitized `attempt.assessment` (answer keys, examAccessCode, allowedIps)
      const { assessment: _strippedAssessment, ...safeAttemptBase } = attempt;
      let updated;
      if (isExternal) {
        if (typeof tx.externalExamAttempt.updateMany === 'function') {
          const claimed = await tx.externalExamAttempt.updateMany({
            where: { id: attempt.id, status: { in: ['STARTED', 'IN_PROGRESS'] } },
            data: { status, submittedAt: now, answers: answersToSave, score, percentage }
          });
          if (!claimed || claimed.count !== 1) {
            throw new Error('ATTEMPT_ALREADY_FINISHED');
          }
          updated = { ...safeAttemptBase, status, submittedAt: now, answers: answersToSave, score, percentage };
        } else {
          updated = await tx.externalExamAttempt.update({
            where: { id: attempt.id },
            data: { status, submittedAt: now, answers: answersToSave, score, percentage }
          });
        }
      } else {
        // Atomic conditional updateMany prevents concurrent double-submission at expiry/finalization boundary
        if (typeof tx.assessmentAttempt.updateMany === 'function') {
          const claimed = await tx.assessmentAttempt.updateMany({
            where: { id: attempt.id, status: { in: ['STARTED', 'IN_PROGRESS'] } },
            data: { status, submittedAt: now, answers: answersToSave, score, totalPoints, percentage }
          });
          if (!claimed || claimed.count !== 1) {
            throw new Error('ATTEMPT_ALREADY_FINISHED');
          }
          updated = { ...safeAttemptBase, status, submittedAt: now, answers: answersToSave, score, totalPoints, percentage };
        } else {
          updated = await tx.assessmentAttempt.update({
            where: { id: attempt.id },
            data: { status, submittedAt: now, answers: answersToSave, score, totalPoints, percentage }
          });
        }
      }
      return updated;
    }, { maxWait: 10000, timeout: 20000 });

    if ((result as any)?.__assessmentExpired) {
      return res.status(403).json({ message: 'انتهى الوقت المحدد للمحاولة ولا يمكن قبول التسليم المتأخر', code: 'ASSESSMENT_EXPIRED' });
    }
    res.json(result);
  } catch (error: any) {
    if (error.message === 'Attempt not found') {
      return res.status(404).json({ message: 'Attempt not found' });
    }
    if (error.message === 'CROSS_INSTITUTION_DENIED') {
      return res.status(403).json({ message: 'Forbidden: Cross-institution submission denied', code: 'CROSS_INSTITUTION_DENIED' });
    }
    if (error.message === 'CHEATING_LOCKOUT') {
      return res.status(403).json({ message: 'Cannot submit, cheating attempt has been locked' });
    }
    if (error.message === 'ATTEMPT_ALREADY_FINISHED') {
      return res.status(403).json({ message: 'تم التسليم مسبقاً ولا يمكن التعديل', code: 'ATTEMPT_ALREADY_FINISHED' });
    }
    if (error.message === 'ASSESSMENT_EXPIRED') {
      return res.status(403).json({ message: 'انتهى الوقت المحدد للمحاولة ولا يمكن قبول التسليم المتأخر', code: 'ASSESSMENT_EXPIRED' });
    }
    if (error.message === 'ASSESSMENT_CLOSED') {
      return res.status(403).json({ message: 'انتهى موعد تسليم التقييم', code: 'ASSESSMENT_CLOSED' });
    }
    res.status(500).json({ message: 'Error submitting assessment', error: error.message });
  }
};

/**
 * GET /api/assessments/:id/attempts/:attemptId/review
 */
export const getAssessmentReview = async (req: AuthRequest, res: Response) => {
  try {
    const { id: assessmentId, attemptId } = req.params;
    const userId = req.user?.userId;
    const role = req.user?.role;

    let attempt: any = await db.assessmentAttempt.findUnique({
      where: { id: attemptId },
      include: {
        student: { select: { id: true, name: true, institutionId: true } },
        assessment: {
          select: {
            id: true,
            title: true,
            type: true,
            totalPoints: true,
            teacherId: true,
            questions: true,
            course: { select: { institutionId: true } },
            teacher: { select: { institutionId: true } }
          }
        }
      }
    });

    let isExternalAttempt = false;
    if (!attempt) {
      const extAttempt = await db.externalExamAttempt.findUnique({
        where: { id: attemptId },
        include: {
          assessment: {
            select: {
              id: true,
              title: true,
              type: true,
              totalPoints: true,
              teacherId: true,
              questions: true,
              course: { select: { institutionId: true } },
              teacher: { select: { institutionId: true } }
            }
          }
        }
      });
      if (extAttempt) {
        isExternalAttempt = true;
        attempt = {
          ...extAttempt,
          studentId: 'external',
          student: { id: 'external', name: extAttempt.studentName }
        };
      }
    }

    if (!attempt || attempt.assessmentId !== assessmentId) {
      return res.status(404).json({ message: 'Attempt not found' });
    }

    // Security Authorization (institution-scoped, canonical Primary Manager)
    let authorized = false;
    const isRequesterExternal = req.user?.isExternalStudent;
    const callerInstitutionId = getCallerInstitutionId(req);
    const assessmentInstId = resolveAssessmentInstitutionId(attempt.assessment);
    const isPM = isCanonicalPrimaryManager(req);

    if (!isRequesterExternal) {
      if (!callerInstitutionId || !assessmentInstId || assessmentInstId !== callerInstitutionId) {
        return res.status(403).json({ message: 'Forbidden: Cross-institution attempt review denied' });
      }
    }

    if (isPM) {
      authorized = true;
    } else if (role === 'TEACHER') {
      if (attempt.assessment.teacherId === userId) authorized = true;
    } else if (isRequesterExternal) {
      if (isExternalAttempt && Boolean(req.user?.externalSessionId) && attempt.accessSessionId === req.user?.externalSessionId) {
        authorized = true;
      }
    } else if (role === 'PARENT' && !isExternalAttempt) {
      const parentRel = await db.user.findFirst({
        where: { id: userId, institutionId: callerInstitutionId!, children: { some: { id: attempt.studentId, institutionId: callerInstitutionId! } } }
      });
      if (parentRel) authorized = true;
    } else if (role?.includes('STUDENT') && !isExternalAttempt) {
      if (attempt.studentId === userId) authorized = true;
    }

    if (!authorized) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // Block reviews on active attempts for students/parents/guests/external
    if (role !== 'ADMIN' && role !== 'TEACHER') {
      if (!['SUBMITTED', 'GRADED', 'TIME_EXPIRED', 'CHEATING'].includes(attempt.status)) {
        return res.status(403).json({ message: 'Forbidden: Review is not available for active attempts.' });
      }
    }

    // Format Response
    const rawQuestions = (attempt.assessment.questions as any[]) || [];
    const studentAnswers = (attempt.answers as any[]) || [];

    const isTeacherOrAdmin = role === 'TEACHER' || role === 'ADMIN';

    const questionsReview = rawQuestions.map((q) => {
      const sAns = studentAnswers.find(a => String(a.questionId) === String(q.id));
      
      const rawStudentAnswer = sAns?.answer ?? sAns?.selectedOption ?? null;
      const studentAnswer = normalizeAnswer(q, rawStudentAnswer);
      const correctAnswer = normalizeAnswer(q, q.correct !== undefined ? q.correct : q.correctAnswer);
      
      const maxPts = q.points || 1;
      
      const isCorrect = studentAnswer !== null && studentAnswer !== undefined && studentAnswer !== "" && String(studentAnswer) === String(correctAnswer);
      const pointsEarned = isCorrect ? maxPts : 0;

      const reviewQ: any = {
        id: q.id,
        questionText: q.questionText || q.text,
        imageUrl: q.imageUrl || null,
        mathExpression: q.mathExpression || null,
        diagram: q.diagram || null,
        given: q.given || null,
        required: q.required || null,
        options: q.options || [],
        studentAnswer: studentAnswer,
        correctAnswer: correctAnswer,
        isCorrect: isCorrect,
        pointsEarned: pointsEarned,
        points: maxPts,
        solutionSteps: q.solutionSteps || [],
        solutionExplanation: q.solutionExplanation || null,
      };

      // Only include generationLogic and validationStatus for Teacher/Admin
      if (isTeacherOrAdmin) {
        reviewQ.validationStatus = q.validationStatus || null;
        reviewQ.generationLogic = q.generationLogic || null;
      }

      return reviewQ;
    });

    res.json({
      assessment: {
        id: attempt.assessment.id,
        title: attempt.assessment.title,
        type: attempt.assessment.type,
        totalPoints: attempt.assessment.totalPoints
      },
      student: attempt.student,
      attempt: {
        id: attempt.id,
        status: attempt.status,
        score: attempt.score,
        totalPoints: attempt.totalPoints,
        percentage: attempt.percentage,
        ...((role === 'ADMIN' || (role === 'TEACHER' && attempt.assessment.teacherId === userId)) ? { ipAddress: attempt.ipAddress, userAgent: attempt.userAgent } : {})
      },
      questions: questionsReview
    });

  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching review', error: error.message });
  }
};


/**
 * GET /api/assessments/teacher/results/:id
 */
export const getAssessmentResults = async (req: AuthRequest, res: Response) => {
  try {
    const callerInstitutionId = getCallerInstitutionId(req);
    if (!callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }
    const assessment = await db.assessment.findUnique({
      where: { id: req.params.id },
      include: {
        course: { select: { institutionId: true } },
        teacher: { select: { institutionId: true } },
        attempts: {
          include: { student: { select: { id: true, name: true, email: true, phone: true, isGuest: true } } },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!assessment) return res.status(404).json({ message: 'Assessment not found' });
    const assessmentInstId = resolveAssessmentInstitutionId(assessment);
    if (!assessmentInstId || assessmentInstId !== callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Cross-institution results access denied' });
    }
    if (!isCanonicalPrimaryManager(req) && assessment.teacherId !== req.user!.userId) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    res.json(assessment.attempts);
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching results', error: error.message });
  }
};

/**
 * GET /api/assessments/teacher/students/:studentId
 */
export const getStudentAssessments = async (req: AuthRequest, res: Response) => {
  try {
    const callerInstitutionId = getCallerInstitutionId(req);
    const isPM = isCanonicalPrimaryManager(req);
    const callerRole = (req.user?.role || '').toUpperCase();
    if (!callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }
    if (!isPM && callerRole !== 'TEACHER') {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    const targetStudent = await db.user.findFirst({
      where: { id: req.params.studentId, institutionId: callerInstitutionId, deletedAt: null },
      select: { id: true }
    });
    if (!targetStudent) {
      return res.status(404).json({ message: 'Student not found in your institution' });
    }

    const assessmentScope: any = {
      course: { institutionId: callerInstitutionId }
    };

    if (!isPM) {
      const link = await db.studentTeacher.findFirst({
        where: { studentId: req.params.studentId, teacherId: req.user!.userId, status: 'ACTIVE' },
        select: { id: true }
      });
      if (!link) {
        return res.status(403).json({ message: 'Forbidden: Student is not assigned to this teacher' });
      }
      assessmentScope.teacherId = req.user!.userId;
    }

    const attempts = await db.assessmentAttempt.findMany({
      where: {
        studentId: req.params.studentId,
        assessment: assessmentScope
      },
      include: { assessment: { select: { title: true, type: true, totalPoints: true, passingScore: true } } },
      orderBy: { createdAt: 'desc' }
    });

    res.json(attempts);
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching student assessments', error: error.message });
  }
};

/**
 * GET /api/assessments/parent/children/:studentId
 */
export const getParentChildAssessments = async (req: AuthRequest, res: Response) => {
  try {
    if (req.user!.role !== 'PARENT') return res.status(403).json({ message: 'Forbidden' });
    const callerInstitutionId = getCallerInstitutionId(req);
    if (!callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }

    // Validate ownership within the same institution
    const parentUser = await db.user.findFirst({
      where: {
        id: req.user!.userId,
        institutionId: callerInstitutionId,
        children: { some: { id: req.params.studentId, institutionId: callerInstitutionId, deletedAt: null } }
      }
    });

    if (!parentUser) {
      return res.status(403).json({ message: 'Forbidden: Student is not your child' });
    }

    const attempts = await db.assessmentAttempt.findMany({
      where: {
        studentId: req.params.studentId,
        assessment: {
          course: { institutionId: callerInstitutionId }
        }
      },
      include: { assessment: { select: { title: true, type: true, totalPoints: true } } },
      orderBy: { createdAt: 'desc' }
    });

    res.json(attempts);
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching child assessments', error: error.message });
  }
};

/**
 * POST /api/assessments
 * Create a new assessment
 */
export const createAssessment = async (req: AuthRequest, res: Response) => {
  try {
    const callerInstitutionId = getCallerInstitutionId(req);
    const isPM = isCanonicalPrimaryManager(req);
    const callerRole = (req.user?.role || '').toUpperCase();
    if (!callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }
    if (!isPM && callerRole !== 'TEACHER') {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    const { type, title, courseId, lessonId, durationMinutes, openAt, closeAt, passingScore, questions, showResult, randomization, requiresCamera, allowExternalStudents } = req.body;

    if (!courseId || typeof courseId !== 'string') {
      return res.status(400).json({ message: 'courseId is required' });
    }
    const course = await db.course.findUnique({
      where: { id: courseId },
      select: { id: true, institutionId: true, teacherId: true }
    });
    if (!course || course.institutionId !== callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Cross-institution course access denied' });
    }
    if (!isPM && course.teacherId !== req.user!.userId) {
      return res.status(403).json({ message: 'Forbidden: You do not own this course' });
    }

    // Phase 1.10 (SEC-02): Validate optional lessonId belongs to this exact course & institution
    if (lessonId !== undefined && lessonId !== null && String(lessonId).trim() !== '') {
      const lesson = await db.lesson.findUnique({
        where: { id: String(lessonId) },
        select: { id: true, courseId: true, course: { select: { institutionId: true } } }
      });
      if (!lesson || lesson.courseId !== courseId || lesson.course?.institutionId !== callerInstitutionId) {
        return res.status(403).json({ message: 'Forbidden: Lesson does not belong to the specified course and institution' });
      }
    }

    const examAccessCode = allowExternalStudents ? generateExamAccessCode() : null;

    const assessment = await db.assessment.create({
      data: {
        title,
        type,
        courseId,
        lessonId,
        teacherId: isPM ? (course.teacherId || req.user!.userId) : req.user!.userId,
        durationMinutes: durationMinutes || null,
        openAt: openAt ? new Date(openAt) : null,
        closeAt: closeAt ? new Date(closeAt) : null,
        passingScore: passingScore || null,
        questions: questions || [],
        showResult: showResult ?? true,
        randomization: randomization ?? false,
        requiresCamera: requiresCamera ?? false,
        status: 'PUBLISHED',
        allowExternalStudents: !!allowExternalStudents,
        examAccessCode
      }
    });

    if (questions && Array.isArray(questions)) {
      await linkQuestionAssetsToAssessment(assessment.id, questions);
    }

    res.status(201).json(assessment);
  } catch (error: any) {
    res.status(500).json({ message: 'Error creating assessment', error: error.message });
  }
};

/**
 * PUT /api/assessments/:id
 * Update an assessment
 */
export const updateAssessment = async (req: AuthRequest, res: Response) => {
  try {
    const callerInstitutionId = getCallerInstitutionId(req);
    if (!callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }
    const { id } = req.params;
    const assessment = await db.assessment.findUnique({
      where: { id },
      include: {
        course: { select: { institutionId: true } },
        teacher: { select: { institutionId: true } }
      }
    });

    if (!assessment) return res.status(404).json({ message: 'Not found' });
    const assessmentInstId = resolveAssessmentInstitutionId(assessment);
    if (!assessmentInstId || assessmentInstId !== callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Cross-institution assessment update denied' });
    }
    if (!isCanonicalPrimaryManager(req) && assessment.teacherId !== req.user!.userId) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    const { title, durationMinutes, openAt, closeAt, passingScore, questions, showResult, randomization, requiresCamera, allowExternalStudents, allowedIps, regenerateCode, revokeCode } = req.body;

    let examAccessCode = undefined;
    if (revokeCode) {
      examAccessCode = null;
    } else if (regenerateCode) {
      examAccessCode = generateExamAccessCode();
    } else if (allowExternalStudents && !assessment.examAccessCode) {
      examAccessCode = generateExamAccessCode();
    }

    const updated = await db.assessment.update({
      where: { id },
      data: {
        title,
        durationMinutes: durationMinutes !== undefined ? durationMinutes : undefined,
        openAt: openAt !== undefined ? (openAt ? new Date(openAt) : null) : undefined,
        closeAt: closeAt !== undefined ? (closeAt ? new Date(closeAt) : null) : undefined,
        passingScore: passingScore !== undefined ? passingScore : undefined,
        questions: questions !== undefined ? questions : undefined,
        showResult: showResult !== undefined ? showResult : undefined,
        randomization: randomization !== undefined ? randomization : undefined,
        requiresCamera: requiresCamera !== undefined ? requiresCamera : undefined,
        allowExternalStudents: allowExternalStudents !== undefined ? !!allowExternalStudents : undefined,
        allowedIps: allowedIps !== undefined ? (allowedIps || null) : undefined,
        examAccessCode
      }
    });

    if (questions && Array.isArray(questions)) {
      await linkQuestionAssetsToAssessment(id, questions);
    }

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ message: 'Error updating assessment', error: error.message });
  }
};

/**
 * DELETE /api/assessments/:id
 * Delete an assessment
 */
export const deleteAssessment = async (req: AuthRequest, res: Response) => {
  try {
    const callerInstitutionId = getCallerInstitutionId(req);
    if (!callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }
    const { id } = req.params;
    const assessment = await db.assessment.findUnique({
      where: { id },
      include: {
        course: { select: { institutionId: true } },
        teacher: { select: { institutionId: true } }
      }
    });

    if (!assessment) return res.status(404).json({ message: 'Not found' });
    const assessmentInstId = resolveAssessmentInstitutionId(assessment);
    if (!assessmentInstId || assessmentInstId !== callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Cross-institution assessment deletion denied' });
    }
    if (!isCanonicalPrimaryManager(req) && assessment.teacherId !== req.user!.userId) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    await db.assessment.delete({ where: { id } });
    res.json({ message: 'Assessment deleted' });
  } catch (error: any) {
    res.status(500).json({ message: 'Error deleting assessment', error: error.message });
  }
};

export function generateExamAccessCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const segment = () => Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${segment()}-${segment()}-${segment()}`;
}

export const reportAssessmentViolation = async (req: AuthRequest, res: Response) => {
  try {
    const assessmentId = req.params.id;
    const { type } = req.body;
    const isExternal = req.user?.isExternalStudent;

    const result = await db.$transaction(async (tx) => {
      let attempt: any;
      if (isExternal) {
        await tx.$executeRaw`SELECT "id" FROM "ExternalExamAttempt" WHERE "accessSessionId" = ${req.user?.externalSessionId} FOR UPDATE`;
        attempt = await tx.externalExamAttempt.findUnique({
          where: { accessSessionId: req.user?.externalSessionId }
        });
      } else {
        const studentId = req.user!.userId;
        await tx.$executeRaw`SELECT "id" FROM "AssessmentAttempt" WHERE "studentId" = ${studentId} AND "assessmentId" = ${assessmentId} FOR UPDATE`;
        attempt = await tx.assessmentAttempt.findUnique({
          where: { studentId_assessmentId: { studentId, assessmentId } }
        });
      }

      if (!attempt) throw new Error('Attempt not found');
      if (['SUBMITTED', 'GRADED', 'TIME_EXPIRED', 'CHEATING'].includes(attempt.status) || attempt.cheatingDetected) {
        throw new Error('ATTEMPT_ALREADY_FINISHED_OR_LOCKED');
      }

      // Validate violation type — VISIBILITY_VISIBLE is informational and never increments count
      const COUNTING_TYPES = ['TAB_SWITCH', 'WINDOW_BLUR', 'VISIBILITY_HIDDEN'];
      const INFO_TYPES = ['VISIBILITY_VISIBLE'];
      const ALL_VALID_TYPES = [...COUNTING_TYPES, 'VISIBILITY_VISIBLE', 'UNKNOWN'];
      const resolvedType = ALL_VALID_TYPES.includes(type) ? type : 'UNKNOWN';
      const isCountingViolation = COUNTING_TYPES.includes(resolvedType);

      const currentViolations = Array.isArray(attempt.violations) ? attempt.violations : [];
      const updatedViolations = [...currentViolations, { type: resolvedType, timestamp: new Date() }];

      // Only increment counter for counting violations
      const nextViolationCount = isCountingViolation ? attempt.violationCount + 1 : attempt.violationCount;

      let updatedStatus = attempt.status;
      let score = attempt.score;
      let percentage = attempt.percentage;
      let cheatingDetected: boolean = attempt.cheatingDetected;
      let cheatingReason = attempt.cheatingReason;
      let cheatingDetectedAt = attempt.cheatingDetectedAt;

      if (nextViolationCount >= 3) {
        updatedStatus = 'CHEATING';
        score = 0;
        percentage = 0;
        cheatingDetected = true;
        cheatingReason = `تم رصد مغادرة بيئة الامتحان أكثر من الحد المسموح به (${type})`;
        cheatingDetectedAt = new Date();
      }

      let updatedAttempt;
      if (isExternal) {
        updatedAttempt = await tx.externalExamAttempt.update({
          where: { id: attempt.id },
          data: {
            violationCount: nextViolationCount,
            violations: updatedViolations,
            status: updatedStatus as any,
            score,
            percentage,
            cheatingDetected,
            cheatingReason,
            cheatingDetectedAt,
            submittedAt: updatedStatus === 'CHEATING' ? new Date() : attempt.submittedAt
          }
        });
      } else {
        updatedAttempt = await tx.assessmentAttempt.update({
          where: { id: attempt.id },
          data: {
            violationCount: nextViolationCount,
            violations: updatedViolations,
            status: updatedStatus as any,
            score,
            percentage,
            cheatingDetected,
            cheatingReason,
            cheatingDetectedAt,
            submittedAt: updatedStatus === 'CHEATING' ? new Date() : attempt.submittedAt
          }
        });
      }

      return updatedAttempt;
    }, { maxWait: 10000, timeout: 20000 });

    res.json({
      violationCount: result.violationCount,
      status: result.status,
      isDisqualified: result.status === 'CHEATING'
    });

  } catch (error: any) {
    console.error('reportAssessmentViolation error:', error);
    if (error.message === 'Attempt not found') {
      return res.status(404).json({ message: 'Attempt not found' });
    }
    if (error.message === 'ATTEMPT_ALREADY_FINISHED_OR_LOCKED') {
      return res.status(403).json({ message: 'Cannot report violation, attempt already finished or terminated' });
    }
    res.status(500).json({ message: 'Error reporting violation', error: error.message });
  }
};

/**
 * GET /api/assessments/teacher/external-results/:id
 */
export const getExternalResults = async (req: AuthRequest, res: Response) => {
  try {
    const callerInstitutionId = getCallerInstitutionId(req);
    if (!callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }
    const assessment = await db.assessment.findUnique({
      where: { id: req.params.id },
      include: {
        course: { select: { institutionId: true } },
        teacher: { select: { institutionId: true } }
      }
    });

    if (!assessment) return res.status(404).json({ message: 'Assessment not found' });
    const assessmentInstId = resolveAssessmentInstitutionId(assessment);
    if (!assessmentInstId || assessmentInstId !== callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Cross-institution external results denied' });
    }
    if (!isCanonicalPrimaryManager(req) && assessment.teacherId !== req.user!.userId) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    const attempts = await db.externalExamAttempt.findMany({
      where: { assessmentId: assessment.id },
      orderBy: { createdAt: 'desc' }
    });

    res.json(attempts);
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching external results', error: error.message });
  }
};

/**
 * GET /api/assessments/admin/external-attempts
 */
export const getAllExternalAttempts = async (req: AuthRequest, res: Response) => {
  try {
    const callerInstitutionId = getCallerInstitutionId(req);
    if (!isCanonicalPrimaryManager(req) || !callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Canonical Primary Manager with institution context required' });
    }

    const attempts = await db.externalExamAttempt.findMany({
      where: {
        assessment: {
          course: { institutionId: callerInstitutionId }
        }
      },
      include: {
        assessment: {
          select: { title: true, courseId: true, teacher: { select: { name: true } } }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(attempts);
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching all external attempts', error: error.message });
  }
};

/**
 * Helper to associate temporary question assets with the parent assessment.
 * Phase 1.8 (SEC-05): NEVER re-link an asset already owned by another assessment (prevents cross-tenant hijacking).
 */
export async function linkQuestionAssetsToAssessment(assessmentId: string, questions: any[]) {
  if (!Array.isArray(questions)) return;
  const assetIds: string[] = [];
  const storageKeys: string[] = [];
  for (const q of questions) {
    if (q.imageAssetId) assetIds.push(q.imageAssetId);
    if (q.imageStorageKey) storageKeys.push(q.imageStorageKey);
    if (q.imageUrl && typeof q.imageUrl === 'string') {
      const match = q.imageUrl.match(/assessment-assets\/[a-zA-Z0-9_\-\.]+/);
      if (match) storageKeys.push(match[0]);
    }
  }

  if (assetIds.length > 0 || storageKeys.length > 0) {
    await (db as any).temporaryAsset.updateMany({
      where: {
        deletedAt: null,
        // Only link unlinked drafts (assessmentId: null) or assets already bound to THIS assessment
        assessmentId: null,
        OR: [
          ...(assetIds.length > 0 ? [{ id: { in: assetIds } }] : []),
          ...(storageKeys.length > 0 ? [{ storageKey: { in: storageKeys } }] : [])
        ]
      },
      data: {
        assessmentId
      }
    });
  }
}

/**
 * POST /api/assessments/:id/assets/upload OR /api/assessments/assets/upload
 * Upload a question image asset with strict server-side validation and IDOR protection.
 */
export const uploadQuestionAsset = async (req: AuthRequest, res: Response) => {
  try {
    const userRole = (req.user?.role || '').toUpperCase();
    if (userRole !== 'ADMIN' && userRole !== 'TEACHER') {
      return res.status(403).json({ message: 'Forbidden: Only teachers and admins can upload question assets' });
    }

    const assessmentId = req.params.id || req.body.assessmentId;
    let validatedAssessmentId: string | null = null;

    if (assessmentId && assessmentId !== 'draft' && assessmentId !== 'temp' && !assessmentId.startsWith('draft-')) {
      const callerInstId = (req as any).tenantContext?.institutionId || req.user?.institutionId;
      if (!callerInstId) {
        return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
      }
      const assessment = await db.assessment.findUnique({
        where: { id: assessmentId },
        include: {
          course: { select: { institutionId: true } },
          teacher: { select: { institutionId: true } }
        }
      });
      if (!assessment) {
        return res.status(404).json({ message: 'Assessment not found' });
      }
      // Phase 1.10 (SEC-05): Fail closed if assessment institution metadata is missing or mismatched
      const assessmentInstId = resolveAssessmentInstitutionId(assessment);
      if (!assessmentInstId || assessmentInstId !== callerInstId) {
        return res.status(403).json({ message: 'Forbidden: Cross-institution assessment asset upload denied' });
      }
      const isPrimaryManager = userRole === 'ADMIN' && req.user?.isPrimaryManager === true;
      if (!isPrimaryManager && assessment.teacherId !== req.user!.userId) {
        return res.status(403).json({ message: 'Forbidden: Unauthorized assessment access' });
      }
      validatedAssessmentId = assessment.id;
    }

    let fileBuffer: Buffer | null = null;
    let originalName = 'upload.png';
    let mimeType = 'image/png';

    if (req.file) {
      fileBuffer = req.file.buffer;
      originalName = req.file.originalname;
      mimeType = req.file.mimetype;
    } else if (req.body.imageBase64) {
      const base64Str = req.body.imageBase64;
      const matches = base64Str.match(/^data:([A-Za-z\-+\/]+);base64,(.+)$/);
      if (matches && matches.length === 3) {
        mimeType = matches[1];
        fileBuffer = Buffer.from(matches[2], 'base64');
      } else {
        fileBuffer = Buffer.from(base64Str, 'base64');
      }
      if (req.body.filename) originalName = req.body.filename;
      if (req.body.mimeType) mimeType = req.body.mimeType;
    }

    if (!fileBuffer || fileBuffer.length === 0) {
      return res.status(400).json({ message: 'No image file or data provided' });
    }

    // SEC-05: Dual server-side validation — magic-byte signature + disguised-executable inspection
    const validation = validateImageSignature(fileBuffer, mimeType, originalName);
    const effectiveMime = validation.detectedMime || mimeType;
    if (!validation.valid || !validateMagicBytes(fileBuffer, effectiveMime)) {
      return res.status(400).json({ message: `Upload rejected: ${validation.error || 'Invalid magic bytes'}` });
    }

    const uploadResult = await uploadBuffer(fileBuffer, originalName, effectiveMime, 'assessment-assets');

    // Create TemporaryAsset record in database
    const asset = await (db as any).temporaryAsset.create({
      data: {
        storageKey: uploadResult.filename,
        url: uploadResult.url,
        assessmentId: validatedAssessmentId,
        questionId: req.body.questionId || null,
        mimeType: uploadResult.mimetype,
        sizeBytes: uploadResult.size,
      }
    });

    res.status(201).json({
      assetId: asset.id,
      storageKey: asset.storageKey,
      url: asset.url,
      mimeType: asset.mimeType,
      sizeBytes: asset.sizeBytes,
      assessmentId: asset.assessmentId,
      questionId: asset.questionId
    });
  } catch (error: any) {
    logger.error(`[UploadQuestionAsset] Error: ${error.message}`);
    res.status(500).json({ message: 'Failed to upload question asset', error: error.message });
  }
};

/**
 * DELETE /api/assessments/assets/:assetId OR /api/assessments/:id/assets/:assetId
 * Idempotent asset deletion with strict authorization.
 */
export const deleteQuestionAsset = async (req: AuthRequest, res: Response) => {
  try {
    const callerInstitutionId = getCallerInstitutionId(req);
    const isPM = isCanonicalPrimaryManager(req);
    const userRole = (req.user?.role || '').toUpperCase();
    if (!callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }
    if (!isPM && userRole !== 'TEACHER') {
      return res.status(403).json({ message: 'Forbidden: Only teachers and primary managers can delete question assets' });
    }

    const { assetId } = req.params;
    const asset = await (db as any).temporaryAsset.findUnique({
      where: { id: assetId }
    });

    if (!asset) {
      return res.status(404).json({ message: 'Asset not found' });
    }

    // Phase 1.8 (SEC-05): Fail closed on unlinked drafts (no institutionId/uploaderId on TemporaryAsset until Phase 2)
    // and enforce authoritative institution + ownership on linked assets.
    if (!asset.assessmentId) {
      return res.status(403).json({
        message: 'Forbidden: Unlinked draft assets cannot be deleted directly without authoritative ownership metadata'
      });
    }

    const assessment = await db.assessment.findUnique({
      where: { id: asset.assessmentId },
      include: {
        course: { select: { institutionId: true } },
        teacher: { select: { institutionId: true } }
      }
    });
    const assessmentInstId = resolveAssessmentInstitutionId(assessment);
    if (!assessment || !assessmentInstId || assessmentInstId !== callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Cross-institution assessment asset deletion denied' });
    }
    if (!isPM && assessment.teacherId !== req.user!.userId) {
      return res.status(403).json({ message: 'Forbidden: Unauthorized assessment asset deletion' });
    }

    // Idempotent deletion from storage
    await deleteFile(asset.storageKey);

    // Mark as deleted in DB
    await (db as any).temporaryAsset.update({
      where: { id: assetId },
      data: { deletedAt: new Date() }
    });

    res.json({ message: 'Asset deleted successfully', assetId });
  } catch (error: any) {
    logger.error(`[DeleteQuestionAsset] Error: ${error.message}`);
    res.status(500).json({ message: 'Failed to delete asset', error: error.message });
  }
};

/**
 * GET /api/assessments/:id/assets
 */
export const getAssessmentAssets = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const assessment = await db.assessment.findUnique({
      where: { id },
      include: {
        course: { select: { institutionId: true } },
        teacher: { select: { institutionId: true } }
      }
    });
    if (!assessment) return res.status(404).json({ message: 'Assessment not found' });

    const isExternalOrGuest = !!(req.user?.isGuest || req.user?.isExternalStudent || req.user?.role === 'EXTERNAL_STUDENT');
    const callerInstitutionId = getCallerInstitutionId(req);
    const isPM = isCanonicalPrimaryManager(req);
    const userRole = (req.user?.role || '').toUpperCase();

    if (!isExternalOrGuest) {
      const assessmentInstId = resolveAssessmentInstitutionId(assessment);
      if (!callerInstitutionId || !assessmentInstId || assessmentInstId !== callerInstitutionId) {
        return res.status(403).json({ message: 'Forbidden: Cross-institution asset enumeration denied' });
      }
    }

    if (!isPM && !(userRole === 'TEACHER' && assessment.teacherId === req.user?.userId)) {
      const authError = await validateEnrollment(
        req.user?.userId || '',
        userRole,
        assessment.courseId,
        isExternalOrGuest,
        assessment.id,
        callerInstitutionId,
        isPM,
        req.user?.assessmentId || req.user?.guestAssessmentId || null
      );
      if (authError) return res.status(403).json({ message: 'Unauthorized access' });
    }

    const assets = await (db as any).temporaryAsset.findMany({
      where: { assessmentId: id, deletedAt: null },
      select: {
        id: true,
        storageKey: true,
        url: true,
        questionId: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true
      }
    });

    res.json({ data: assets });
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching assessment assets', error: error.message });
  }
};

/**
 * POST /api/assessments/admin/cleanup-assets
 */
export const cleanupAssessmentAssets = async (req: AuthRequest, res: Response) => {
  try {
    const callerInstitutionId = getCallerInstitutionId(req);
    if (!isCanonicalPrimaryManager(req) || !callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Canonical Primary Manager with institution context required' });
    }

    const assessmentId = req.query.assessmentId as string | undefined;
    if (!assessmentId) {
      return res.status(400).json({ message: 'assessmentId query parameter is required for tenant-scoped cleanup' });
    }
    const assessment = await db.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        course: { select: { institutionId: true } },
        teacher: { select: { institutionId: true } }
      }
    });
    const assessmentInstId = resolveAssessmentInstitutionId(assessment);
    if (!assessment || !assessmentInstId || assessmentInstId !== callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Cross-institution asset cleanup denied' });
    }

    const result = await runTemporaryAssetCleanup(assessmentId);

    res.json(result);
  } catch (error: any) {
    res.status(500).json({ message: 'Error executing asset cleanup', error: error.message });
  }
};

