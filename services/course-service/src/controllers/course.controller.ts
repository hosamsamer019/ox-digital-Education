import { Request, Response } from 'express';
import { db } from '../../../../packages/database/src/index.js';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { z } from 'zod';
import { checkUserEnrollment, isTeacherScopedStudentAccessAllowed } from '../utils/enrollment.js';
import { io } from '../socket.js';
import { generateVideoTicket } from '../services/videoToken.service.js';
import { getHlsObjectStream } from '../services/storage.adapter.js';
import path from 'path';
import fs from 'fs';
import { logger } from '@shared/utils';
import https from 'node:https';
import http from 'node:http';
import { isGoogleDriveUrl, isYouTubeUrl, requestDriveIngestion } from '../services/driveIngestion.service.js';
import { classifyVideoSource } from '../services/videoProvider.service.js';
import {
  isGoogleDriveApiConfigured,
  fetchDriveFileMetadata,
  openDriveMediaStream,
  validateDriveVideoMimeType,
} from '../services/googleDriveStream.service.js';
import {
  PRIVATE_UPLOAD_SUBDIRECTORIES,
  isPathWithin,
  parseSafeUploadSegments,
} from '../middlewares/staticUploads.middleware.js';
import { evaluateLessonAccessForStudent, isSafeContentUrl } from './brdEducation.controller.js';

const courseCreateSchema = z.object({
  title: z.string().min(3),
  description: z.string().optional(),
  order: z.number().int().min(0).optional().default(0),
  category: z.string().optional(),
  price: z.number().min(0).optional().default(0),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional().default('PUBLISHED'),
  teacherId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional().nullable(),
  academicLevel: z.enum(['PREP_1', 'PREP_2', 'PREP_3', 'SEC_1', 'SEC_2', 'SEC_3']).optional().nullable(),
  country: z.string().optional().nullable(),
  educationLevel: z.string().optional().nullable(),
  gradeLevel: z.string().optional().nullable()
});

const courseUpdateSchema = z.object({
  title: z.string().min(3).optional(),
  description: z.string().optional(),
  order: z.number().int().min(0).optional(),
  category: z.string().optional(),
  price: z.number().min(0).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  teacherId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional().nullable(),
  academicLevel: z.enum(['PREP_1', 'PREP_2', 'PREP_3', 'SEC_1', 'SEC_2', 'SEC_3']).optional().nullable(),
  country: z.string().optional().nullable(),
  educationLevel: z.string().optional().nullable(),
  gradeLevel: z.string().optional().nullable()
});

export const getRequesterInfo = (req: AuthRequest) => {
  const role = (req.user?.role || '').toUpperCase();
  const userId = req.user?.userId || (req.user as any)?.id;
  const isPrimaryManager =
    (role === 'ADMIN' || role === 'PRIMARY_MANAGER') &&
    Boolean((req.user as any)?.isPrimaryManager);
  const isManagerOrAdmin =
    role === 'ADMIN' ||
    role === 'PRIMARY_MANAGER' ||
    Boolean((req.user as any)?.isPrimaryManager);
  return { role, userId, isManagerOrAdmin, isPrimaryManager };
};

export const getAuthorizedInstitutionId = (req: AuthRequest): string | null => {
  const raw = (req as any).tenantContext?.institutionId ?? (req.user as any)?.institutionId ?? null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
};

/**
 * Authoritative branch ownership validation.
 * Ensures a branch exists, is not soft-deleted, and strictly belongs to the authoritative institution.
 */
export async function validateBranchOwnership(
  branchId: string,
  institutionId: string | null | undefined
): Promise<boolean> {
  if (!branchId || !institutionId) {
    return false;
  }
  const branch = await db.branch.findFirst({
    where: {
      id: branchId,
      institutionId,
      deletedAt: null
    },
    select: { id: true, institutionId: true }
  });
  return Boolean(branch);
}

const safeUrlField = z
  .string()
  .optional()
  .nullable()
  .refine((val) => isSafeContentUrl(val), { message: 'Unsafe or invalid URL protocol' });

const lessonCreateSchema = z.object({
  title: z.string().min(3, 'Title is too short'),
  order: z.number().int().min(0).optional().default(0),
  videoUrl: safeUrlField,
  homeworkVideoUrl: safeUrlField,
  fileUrl: safeUrlField,
  pdfUrl: safeUrlField,
  isPublished: z.boolean().optional().default(true),
  scheduledPublishAt: z.string().datetime({ offset: true }).optional().nullable(),
  prerequisiteAssessmentId: z.string().uuid().optional().nullable(),
  prerequisitePassingScore: z.number().min(0).max(999.99).optional().nullable(),
  courseId: z.string().uuid('Invalid Course ID'),
  quizzes: z.array(z.object({
    timestampSec: z.number().min(0),
    question: z.string(),
    options: z.array(z.string()),
    correctAnswer: z.string()
  })).optional()
});

const lessonUpdateSchema = z.object({
  title: z.string().min(3).optional(),
  order: z.number().int().min(0).optional(),
  videoUrl: safeUrlField,
  homeworkVideoUrl: safeUrlField,
  fileUrl: safeUrlField,
  pdfUrl: safeUrlField,
  isPublished: z.boolean().optional(),
  scheduledPublishAt: z.string().datetime({ offset: true }).optional().nullable(),
  prerequisiteAssessmentId: z.string().uuid().optional().nullable(),
  prerequisitePassingScore: z.number().min(0).max(999.99).optional().nullable(),
  quizzes: z.array(z.object({
    id: z.string().uuid().optional(),
    timestampSec: z.number().min(0),
    question: z.string(),
    options: z.array(z.string()),
    correctAnswer: z.string()
  })).optional()
});

/**
 * Phase 2.4.3 (MEDIUM-5 Closure): Single authoritative sanitizer for every student-facing
 * lesson object (getCourses, getCourseDetails, getLessons, getLessonDetails).
 * - Never exposes raw videoUrl, homeworkVideoUrl, or internal activeMedia
 *   (canonicalSource / masterPlaylistKey) to students.
 * - Preserves structured provider descriptors (videoProvider, hasVideo, youtubeVideoId,
 *   homeworkVideoProvider, hasHomeworkVideo, homeworkYoutubeVideoId) for in-platform playback.
 */
export function sanitizeLessonForStudentResponse(lesson: any): any {
  if (!lesson || typeof lesson !== 'object') return lesson;
  const expC = classifyVideoSource(lesson.videoUrl);
  const hwC = classifyVideoSource(lesson.homeworkVideoUrl);
  const { activeMedia: _omitActiveMedia, ...safeBase } = lesson;
  return {
    ...safeBase,
    videoProvider: expC.provider,
    hasVideo: expC.provider !== 'empty',
    youtubeVideoId: expC.provider === 'youtube' ? (expC.videoId ?? null) : null,
    homeworkVideoProvider: hwC.provider,
    hasHomeworkVideo: hwC.provider !== 'empty',
    homeworkYoutubeVideoId: hwC.provider === 'youtube' ? (hwC.videoId ?? null) : null,
    videoUrl: null,
    homeworkVideoUrl: null,
  };
}

export const getCourses = async (req: AuthRequest, res: Response) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 10));
    const skip = (page - 1) * limit;

    let whereClause: any = {};
    const { role: requesterRole, userId: requesterId, isManagerOrAdmin, isPrimaryManager } = getRequesterInfo(req);
    const isStudent =
      requesterRole === 'ONLINE_STUDENT' ||
      requesterRole === 'CENTER_STUDENT' ||
      requesterRole === 'STUDENT';

    // Authoritative server-side tenant isolation: scope courses strictly to authenticated institution
    const institutionId = getAuthorizedInstitutionId(req);

    if (requesterRole === 'TEACHER') {
      whereClause.teacherId = requesterId;
      if (institutionId) {
        whereClause.OR = [
          { institutionId },
          { institutionId: null, teacherId: requesterId }
        ];
      } else {
        whereClause.institutionId = null;
      }
    } else if (isStudent) {
      if (!institutionId) {
        return res.json({ data: [], total: 0, page, limit, totalPages: 0 });
      }
      whereClause.enrollments = { some: { studentId: requesterId } };
      whereClause.institutionId = institutionId;
    } else if (isPrimaryManager) {
      // PRIMARY MANAGER: Scope strictly to manager's institution (fail-closed)
      if (!institutionId) {
        return res.json({ data: [], total: 0, page, limit, totalPages: 0 });
      }
      whereClause.institutionId = institutionId;
    } else {
      // CRIT-01 / HIGH-01: Explicit fail-closed denial for PARENT, ACCOUNTANT, non-PM ADMIN, or unknown roles
      return res.status(403).json({ message: 'Forbidden: Role is not authorized to list courses' });
    }

    // Status filter handling
    const statusQuery = (req.query.status as string || '').toUpperCase();
    const includeArchived = req.query.includeArchived === 'true';

    if (statusQuery === 'ARCHIVED') {
      whereClause.status = 'ARCHIVED';
    } else if (statusQuery === 'PUBLISHED' || statusQuery === 'DRAFT') {
      whereClause.status = statusQuery;
      whereClause.deletedAt = null;
    } else if (statusQuery === 'ALL' && includeArchived) {
      // Explicitly requested ALL including archived
    } else {
      // Default / ACTIVE / ALL without includeArchived:
      // Exclude archived/deleted courses from active platform views
      whereClause.deletedAt = null;
      whereClause.status = { not: 'ARCHIVED' };
    }

    // Case-insensitive search filter by title
    if (typeof req.query.search === 'string' && req.query.search.trim().length > 0) {
      whereClause.title = {
        contains: req.query.search.trim(),
        mode: 'insensitive'
      };
    }

    // Teacher filter for managers
    if (isManagerOrAdmin && typeof req.query.teacherId === 'string' && req.query.teacherId.trim().length > 0) {
      whereClause.teacherId = req.query.teacherId.trim();
    }

    // Branch filter
    if (typeof req.query.branchId === 'string' && req.query.branchId.trim().length > 0) {
      whereClause.branchId = req.query.branchId.trim();
    }
    
    const courses = await (db as any).course.findMany({
      where: whereClause,
      skip,
      take: limit,
      include: {
        lessons: {
          where: { deletedAt: null },
          orderBy: [{ order: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            title: true,
            order: true,
            videoUrl: true,
            homeworkVideoUrl: true,
            pdfUrl: true,
            isPublished: true,
            scheduledPublishAt: true,
            prerequisiteAssessmentId: true,
            prerequisitePassingScore: true,
            deletedAt: true,
            activeMediaId: true,
            activeMedia: { select: { status: true, canonicalSource: true, masterPlaylistKey: true } },
            courseId: true,
            createdAt: true,
            publishedAt: true,
            updatedAt: true,
            progress: isStudent && requesterId ? {
              where: { studentId: requesterId }
            } : false
          }
        },
        teacher: { select: { id: true, name: true, email: true, institutionId: true, branchId: true } },
        _count: {
          select: { enrollments: true, lessons: true, exams: true, homeworks: true }
        }
      },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] as any
    });
    
    // CRIT-01: Enforce FR-04/FR-05/FR-07 server-side access & URL stripping on embedded lessons for students
    const enrichedCourses = await Promise.all(courses.map(async (c: any) => {
      let safeLessons = Array.isArray(c.lessons) ? c.lessons : [];
      if (isStudent && requesterId) {
        const evaluated = await Promise.all(
          safeLessons.map(async (l: any) => {
            const evalRes = await evaluateLessonAccessForStudent(l, requesterId);
            if (!evalRes.visible || !evalRes.sanitizedLesson) return null;
            const sanitized = sanitizeLessonForStudentResponse(evalRes.sanitizedLesson);
            return {
              ...sanitized,
              progress: evalRes.accessState === 'AVAILABLE' ? l.progress : undefined,
            };
          })
        );
        safeLessons = evaluated.filter(Boolean);
      }

      const courseTotalLessons = safeLessons.length;
      let courseCompletedLessons = 0;
      for (const l of safeLessons) {
        const prog = Array.isArray(l.progress) ? l.progress[0] : l.progress;
        if (prog?.watched || prog?.status === 'COMPLETED' || (prog?.progress && prog.progress >= 90)) {
          courseCompletedLessons++;
        }
      }
      const progressPct = courseTotalLessons > 0
        ? Math.min(100, Math.max(0, Math.round((courseCompletedLessons / courseTotalLessons) * 100)))
        : 0;

      return {
        ...c,
        _count: {
          ...(c._count || {}),
          lessons: courseTotalLessons
        },
        lessons: safeLessons,
        lessonsCount: courseTotalLessons,
        completedCount: courseCompletedLessons,
        progress: progressPct,
        completed: courseCompletedLessons,
        totalLessons: courseTotalLessons,
        completedLessons: courseCompletedLessons,
        completionPercentage: progressPct
      };
    }));

    const total = await db.course.count({ where: whereClause });
    
    res.json({
      data: enrichedCourses,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    });
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching courses', error: error.message });
  }
};

export const getAvailableCourses = async (req: AuthRequest, res: Response) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 10);
    const skip = (page - 1) * limit;

    const studentId = req.user?.userId;
    if (!studentId) return res.status(401).json({ message: 'Unauthorized' });
    const callerRole = String(req.user?.role || '').toUpperCase();
    if (!['ONLINE_STUDENT', 'CENTER_STUDENT', 'STUDENT'].includes(callerRole)) {
      return res.status(403).json({ message: 'Forbidden: Only student accounts can self-enroll in courses' });
    }

    const student = await db.user.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ message: 'User not found' });

    const whereClause: any = {
      status: 'PUBLISHED',
      deletedAt: null,
      enrollments: {
        none: { studentId }
      }
    };

    const institutionId = getAuthorizedInstitutionId(req);
    if (!institutionId) {
      return res.json([]);
    }
    whereClause.institutionId = institutionId;

    const orConditions: any[] = [];
    
    if (student.country && student.educationLevel && student.gradeLevel) {
      orConditions.push({
        country: student.country,
        educationLevel: student.educationLevel,
        gradeLevel: student.gradeLevel
      });
      const reverseMap: Record<string, Record<string, string>> = {
        'MIDDLE': { 'FIRST_GRADE': 'PREP_1', 'SECOND_GRADE': 'PREP_2', 'THIRD_GRADE': 'PREP_3' },
        'SECONDARY': { 'FIRST_GRADE': 'SEC_1', 'SECOND_GRADE': 'SEC_2', 'THIRD_GRADE': 'SEC_3' }
      };
      const mappedAcLevel = reverseMap[student.educationLevel]?.[student.gradeLevel];
      if (mappedAcLevel) {
        orConditions.push({ academicLevel: mappedAcLevel });
      }
      orConditions.push({ category: student.gradeLevel });
    }

    if (student.academicLevel) {
      orConditions.push({ academicLevel: student.academicLevel });
      const levelMap: Record<string, { edu: string, grade: string }> = {
        'PREP_1': { edu: 'MIDDLE', grade: 'FIRST_GRADE' },
        'PREP_2': { edu: 'MIDDLE', grade: 'SECOND_GRADE' },
        'PREP_3': { edu: 'MIDDLE', grade: 'THIRD_GRADE' },
        'SEC_1': { edu: 'SECONDARY', grade: 'FIRST_GRADE' },
        'SEC_2': { edu: 'SECONDARY', grade: 'SECOND_GRADE' },
        'SEC_3': { edu: 'SECONDARY', grade: 'THIRD_GRADE' }
      };
      const mapped = levelMap[student.academicLevel];
      if (mapped) {
        orConditions.push({
          educationLevel: mapped.edu,
          gradeLevel: mapped.grade
        });
        orConditions.push({ category: mapped.grade });
      }
    }

    if (orConditions.length > 0) {
      whereClause.OR = orConditions;
    }

    const courses = await (db as any).course.findMany({
      where: whereClause,
      skip,
      take: limit,
      include: {
        teacher: { select: { id: true, name: true } },
        _count: {
          select: {
            lessons: { where: { deletedAt: null, isPublished: true } }
          }
        }
      },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] as any
    });

    const mappedAvailable = courses.map((c: any) => ({
      ...c,
      totalLessons: c._count?.lessons ?? 0,
      lessonsCount: c._count?.lessons ?? 0,
    }));

    const total = await db.course.count({ where: whereClause });

    res.json({
      data: mappedAvailable,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    });
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching available courses', error: error.message });
  }
};

export const enrollCourse = async (req: AuthRequest, res: Response) => {
  try {
    const { id: courseId } = req.params;
    const studentId = req.user?.userId;
    if (!studentId) return res.status(401).json({ message: 'Unauthorized' });
    const callerRole = String(req.user?.role || '').toUpperCase();
    if (!['ONLINE_STUDENT', 'CENTER_STUDENT', 'STUDENT'].includes(callerRole)) {
      return res.status(403).json({ message: 'Forbidden: Only student accounts can self-enroll in courses' });
    }

    const student = await db.user.findUnique({ where: { id: studentId } });
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const course = await db.course.findUnique({ where: { id: courseId } });
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (course.status !== 'PUBLISHED' || course.deletedAt !== null) return res.status(403).json({ message: 'Course is not published or has been archived' });

    // Fail-closed Tenant Isolation Guard (matches checkUserEnrollment)
    const institutionId = getAuthorizedInstitutionId(req);
    if (!institutionId || !course.institutionId || course.institutionId !== institutionId) {
      return res.status(403).json({ message: 'Forbidden: Cannot enroll in course outside your institution' });
    }

    if (student.country && student.educationLevel && student.gradeLevel && course.country && course.educationLevel && course.gradeLevel) {
      if (student.country !== course.country || student.educationLevel !== course.educationLevel || student.gradeLevel !== course.gradeLevel) {
        return res.status(403).json({ message: 'Academic level mismatch. You cannot enroll in this course.' });
      }
    } else if (student.academicLevel && course.academicLevel && student.academicLevel !== course.academicLevel) {
      return res.status(403).json({ message: 'Academic level mismatch. You cannot enroll in this course.' });
    }

    const existingEnrollment = await db.courseEnrollment.findFirst({
      where: { courseId, studentId }
    });
    if (existingEnrollment) {
      return res.status(400).json({ message: 'Already enrolled in this course' });
    }

    // Phase 2.6.1 (H-4 / POLICY 01): Enforce authoritative financial access before self-enrollment
    const teacherLink = course.teacherId
      ? await (db as any).studentTeacher?.findUnique?.({
          where: { studentId_teacherId: { studentId, teacherId: course.teacherId } },
          select: { status: true, accessStatus: true, exceptionActiveUntil: true },
        })
      : null;
    if (!isTeacherScopedStudentAccessAllowed(callerRole, (student as any).financialAccessStatus, teacherLink)) {
      return res.status(403).json({
        message: 'Forbidden: Account is financially restricted or locked',
        code: 'FINANCIAL_RESTRICTED',
      });
    }

    // Phase 1.12 (PAY-02) & Phase 2.6.1 (H-4): Paid courses MUST fail closed and require an
    // authoritative COMPLETED payment covering the full course price.
    const coursePrice = Number(course.price);
    if (!Number.isFinite(coursePrice) || coursePrice < 0) {
      return res.status(400).json({ message: 'Invalid course price configuration' });
    }
    if (coursePrice > 0) {
      const completedPayments = await db.payment.findMany({
        where: {
          userId: studentId,
          courseId,
          institutionId,
          status: 'COMPLETED',
        },
        select: { id: true, amount: true },
      });
      const hasFullPayment = Array.isArray(completedPayments) &&
        completedPayments.some((p: any) => Number.isFinite(Number(p.amount)) && Number(p.amount) >= coursePrice);
      if (!hasFullPayment) {
        return res.status(402).json({
          message: 'Payment required before enrolling in this paid course',
          code: 'PAYMENT_REQUIRED',
        });
      }
    }
    
    const enrollment = await db.courseEnrollment.create({
      data: {
        courseId,
        studentId
      }
    });

    res.status(201).json({ message: 'Enrolled successfully', enrollment });
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return res.status(409).json({ message: 'Already enrolled in this course' });
    }
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const postLessonEvents = async (req: AuthRequest, res: Response) => {
  try {
    const { id: lessonId } = req.params;
    const { eventType, playedSeconds, progress, lastTimestamp } = req.body;
    const studentId = req.user?.userId;

    if (!studentId) return res.status(401).json({ message: 'Unauthorized' });

    const lesson = await db.lesson.findUnique({ where: { id: lessonId }, select: { id: true, courseId: true } });
    if (!lesson) return res.status(404).json({ message: 'Lesson not found' });
    
    const isEnrolled = await checkUserEnrollment(req.user, lesson.courseId);
    if (!isEnrolled) return res.status(403).json({ message: 'Forbidden' });

    let videoProgress = await db.videoProgress.findUnique({
      where: { studentId_lessonId: { studentId, lessonId } }
    });

    if (!videoProgress) {
      videoProgress = await db.videoProgress.create({
        data: {
          studentId,
          lessonId,
          status: 'NOT_STARTED',
        }
      });
    }

    const updates: any = { updatedAt: new Date() };
    const historyToResolve: any[] = [];
    const now = new Date();

    if (progress !== undefined) updates.progress = progress;
    if (lastTimestamp !== undefined) updates.lastTimestamp = lastTimestamp;

    if (eventType === 'LESSON_OPENED') {
      if (videoProgress.status === 'NOT_STARTED') {
        updates.status = 'LESSON_OPENED';
      }
      if (!videoProgress.firstOpenedAt) updates.firstOpenedAt = now;
      updates.lastActivityAt = now;
      
      if (videoProgress.currentRiskCode === 'NOT_OPENED_3_DAYS') {
        historyToResolve.push({ code: 'NOT_OPENED_3_DAYS', resolution: 'LESSON_OPENED' });
      }
    } 
    else if (eventType === 'VIDEO_PLAYING') {
      if (!videoProgress.firstActivityAt) updates.firstActivityAt = now;
      if (!videoProgress.firstOpenedAt) updates.firstOpenedAt = now;
      if (videoProgress.status === 'NOT_STARTED' || videoProgress.status === 'LESSON_OPENED') {
        updates.status = 'IN_PROGRESS';
      }
      
      // Session logic: if last activity was > 30 mins ago
      const thirtyMins = 30 * 60 * 1000;
      if (!videoProgress.lastActivityAt || (now.getTime() - videoProgress.lastActivityAt.getTime() > thirtyMins)) {
        updates.watchSessionsCount = videoProgress.watchSessionsCount + 1;
      }
      
      updates.lastActivityAt = now;

      if (videoProgress.currentRiskCode === 'NOT_STARTED_3_DAYS') {
        historyToResolve.push({ code: 'NOT_STARTED_3_DAYS', resolution: 'VIDEO_STARTED' });
      }
      if (videoProgress.currentRiskCode === 'ABANDONED_VIDEO') {
        historyToResolve.push({ code: 'ABANDONED_VIDEO', resolution: 'VIDEO_RESUMED' });
      }
    }
    else if (eventType === 'VIDEO_PAUSED') {
      updates.lastActivityAt = now;
    }
    else if (eventType === 'VIDEO_PROGRESS_TICK') {
      if (playedSeconds) {
        updates.totalWatchTimeSec = videoProgress.totalWatchTimeSec + playedSeconds;
      }
      updates.lastActivityAt = now;
      updates.lastProgressUpdateAt = now;
      if (videoProgress.status === 'NOT_STARTED' || videoProgress.status === 'LESSON_OPENED') {
        updates.status = 'IN_PROGRESS';
      }
    }
    else if (eventType === 'VIDEO_COMPLETED') {
      updates.status = 'COMPLETED';
      updates.watched = true;
      if (!videoProgress.completedAt) updates.completedAt = now;
      updates.completionSource = 'VIDEO_PLAYER';
      updates.lastActivityAt = now;
    }
    else if (eventType === 'QUIZ_SUBMITTED') {
      updates.lastActivityAt = now;
      if (videoProgress.currentRiskCode === 'NOT_OPENED_3_DAYS') {
        historyToResolve.push({ code: 'NOT_OPENED_3_DAYS', resolution: 'QUIZ_SUBMITTED' });
      }
    }

    if (historyToResolve.length > 0) {
      updates.currentRiskLevel = 'NONE';
      updates.currentRiskCode = null;
      
      for (const res of historyToResolve) {
        await db.studentRiskHistory.updateMany({
          where: { 
            studentId, 
            lessonId, 
            riskCode: res.code,
            resolvedAt: null
          },
          data: {
            resolvedAt: now,
            resolutionCode: res.resolution
          }
        });
      }
    }

    const updatedProgress = await db.videoProgress.update({
      where: { studentId_lessonId: { studentId, lessonId } },
      data: updates
    });

    return res.json({ message: 'Event processed', progress: updatedProgress });
  } catch (error: any) {
    console.error('Post event error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const confirmTeacherCompletion = async (req: AuthRequest, res: Response) => {
  try {
    const { id: lessonId } = req.params;
    const { studentId } = req.body;
    const { role: requesterRole, userId: requesterId, isPrimaryManager } = getRequesterInfo(req);
    const institutionId = getAuthorizedInstitutionId(req);

    if (!institutionId || (requesterRole !== 'TEACHER' && !isPrimaryManager)) {
      return res.status(403).json({ message: 'Forbidden: Teacher or Primary Manager required' });
    }
    if (!studentId) return res.status(400).json({ message: 'studentId required' });

    // HIGH-05: Verify lesson and student belong to the authenticated institution and authorized teacher scope
    const [lesson, student] = await Promise.all([
      db.lesson.findFirst({
        where: { id: lessonId, deletedAt: null, course: { institutionId } },
        select: { id: true, course: { select: { teacherId: true, institutionId: true } } }
      }),
      db.user.findFirst({
        where: { id: String(studentId), institutionId, deletedAt: null },
        select: { id: true, role: true }
      })
    ]);
    if (!lesson) {
      return res.status(404).json({ message: 'Lesson not found in authorized institution' });
    }
    if (!isPrimaryManager && lesson.course?.teacherId !== requesterId) {
      return res.status(403).json({ message: 'Forbidden: You do not own this course' });
    }
    if (!student) {
      return res.status(404).json({ message: 'Student not found in authorized institution' });
    }

    let videoProgress = await db.videoProgress.findUnique({
      where: { studentId_lessonId: { studentId, lessonId } }
    });

    if (!videoProgress) {
      videoProgress = await db.videoProgress.create({
        data: {
          studentId,
          lessonId,
          status: 'COMPLETED',
          watched: true,
          completedAt: new Date(),
          completionSource: 'TEACHER_CONFIRMED'
        }
      });
    } else {
      videoProgress = await db.videoProgress.update({
        where: { studentId_lessonId: { studentId, lessonId } },
        data: {
          status: 'COMPLETED',
          watched: true,
          completedAt: videoProgress.completedAt || new Date(),
          completionSource: 'TEACHER_CONFIRMED'
        }
      });
    }
    
    return res.json({ message: 'Completion confirmed', progress: videoProgress });
  } catch (error) {
    console.error('Teacher confirm error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const getStudentVideoAnalytics = async (req: AuthRequest, res: Response) => {
  try {
    const { studentId } = req.params;
    const { role: requesterRole, userId: requesterId, isPrimaryManager } = getRequesterInfo(req);
    const institutionId = getAuthorizedInstitutionId(req);

    if (!institutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing institution context' });
    }

    const isStudent = requesterRole === 'ONLINE_STUDENT' || requesterRole === 'CENTER_STUDENT' || requesterRole === 'STUDENT';
    if (isStudent && studentId !== requesterId) {
      return res.status(403).json({ message: 'Forbidden: Cannot view another student analytics' });
    }
    if (requesterRole === 'PARENT') {
      const child = await db.user.findFirst({
        where: { id: studentId, parentId: requesterId, institutionId, deletedAt: null },
        select: { id: true }
      });
      if (!child) return res.status(403).json({ message: 'Forbidden: Student is not linked to this parent' });
    } else if (!isStudent && requesterRole !== 'TEACHER' && !isPrimaryManager) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // HIGH-05: Verify target student belongs to authenticated institution and scope lessons to institution/teacher
    const student = await db.user.findFirst({
      where: { id: studentId, institutionId, deletedAt: null },
      select: { id: true }
    });
    if (!student) {
      return res.status(404).json({ message: 'Student not found in authorized institution' });
    }

    const lessonScope: any = { deletedAt: null, course: { institutionId } };
    if (requesterRole === 'TEACHER' && !isPrimaryManager) {
      lessonScope.course.teacherId = requesterId;
    }

    const analytics = await db.videoProgress.findMany({
      where: {
        studentId,
        lesson: lessonScope
      },
      include: {
        lesson: {
          select: {
            id: true,
            title: true,
            courseId: true,
            publishedAt: true,
            course: {
              select: {
                id: true,
                title: true,
                status: true,
                teacherId: true
              }
            }
          }
        },
        riskHistory: {
          orderBy: { detectedAt: 'desc' }
        }
      }
    });
    return res.json({ analytics });
  } catch (error) {
    console.error('Analytics fetch error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

export const getLessons = async (req: AuthRequest, res: Response) => {
  try {
    let whereClause: any = { deletedAt: null };
    const { role: requesterRole, userId: requesterId, isPrimaryManager } = getRequesterInfo(req);
    const isStudent =
      requesterRole === 'ONLINE_STUDENT' ||
      requesterRole === 'CENTER_STUDENT' ||
      requesterRole === 'STUDENT';
    const institutionId = getAuthorizedInstitutionId(req);

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 10));
    const skip = (page - 1) * limit;

    if (requesterRole === 'TEACHER') {
      whereClause.course = { teacherId: requesterId, deletedAt: null };
      if (institutionId) {
        whereClause.course.OR = [
          { institutionId },
          { institutionId: null, teacherId: requesterId }
        ];
      } else {
        whereClause.course.institutionId = null;
      }
    } else if (isStudent) {
      if (!institutionId) {
        return res.json({ data: [], total: 0, page, limit, totalPages: 0 });
      }
      whereClause.course = {
        enrollments: { some: { studentId: requesterId } },
        institutionId,
        deletedAt: null
      };
      // CRIT-02: Never return hidden lessons to students
      whereClause.isPublished = true;
    } else if (isPrimaryManager) {
      if (!institutionId) {
        return res.json({ data: [], total: 0, page, limit, totalPages: 0 });
      }
      whereClause.course = { institutionId, deletedAt: null };
    } else {
      // CRIT-02 / HIGH-01: Explicit fail-closed denial for PARENT, ACCOUNTANT, non-PM ADMIN, or unknown roles
      return res.status(403).json({ message: 'Forbidden: Role is not authorized to list lessons' });
    }

    const lessons = await (db as any).lesson.findMany({
      where: whereClause,
      skip,
      take: limit,
      select: {
        id: true,
        title: true,
        order: true,
        videoUrl: true,
        homeworkVideoUrl: true,
        pdfUrl: true,
        isPublished: true,
        scheduledPublishAt: true,
        prerequisiteAssessmentId: true,
        prerequisitePassingScore: true,
        deletedAt: true,
        activeMediaId: true,
        courseId: true,
        createdAt: true,
        publishedAt: true,
        updatedAt: true,
        course: { select: { title: true } }
      },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] as any
    });

    let safeLessons = lessons;
    if (isStudent && requesterId) {
      const evaluated = await Promise.all(
        lessons.map(async (l: any) => {
          const evalRes = await evaluateLessonAccessForStudent(l, requesterId);
          if (!evalRes.visible || !evalRes.sanitizedLesson) return null;
          return sanitizeLessonForStudentResponse({
            ...evalRes.sanitizedLesson,
            course: l.course,
          });
        })
      );
      safeLessons = evaluated.filter(Boolean);
    }
    
    const total = await db.lesson.count({ where: whereClause });
    
    res.json({
      data: safeLessons,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    });
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching lessons' });
  }
};

function sanitizeQuizzesForStudent(quizzes: any[]): any[] {
  if (!Array.isArray(quizzes)) return [];
  return quizzes.map(q => {
    const { correctAnswer, ...rest } = q;
    return rest;
  });
}

export const getLessonDetails = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { role: requesterRole, userId: requesterId, isPrimaryManager } = getRequesterInfo(req);
    const isStudent =
      requesterRole === 'ONLINE_STUDENT' ||
      requesterRole === 'CENTER_STUDENT' ||
      requesterRole === 'STUDENT';
    const isStaff = requesterRole === 'TEACHER' || isPrimaryManager;

    if (!isStudent && !isStaff) {
      return res.status(403).json({ message: 'Forbidden: Role is not authorized to access lesson details' });
    }

    const lesson = await (db as any).lesson.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        order: true,
        videoUrl: true,
        homeworkVideoUrl: true,
        pdfUrl: true,
        isPublished: true,
        scheduledPublishAt: true,
        prerequisiteAssessmentId: true,
        prerequisitePassingScore: true,
        deletedAt: true,
        activeMediaId: true,
        courseId: true,
        createdAt: true,
        publishedAt: true,
        updatedAt: true,
        course: true,
        quizzes: true,
        progress: isStudent && requesterId ? {
          where: { studentId: requesterId }
        } : false
      }
    });
    if (!lesson || lesson.deletedAt) return res.status(404).json({ message: 'Lesson not found' });

    const institutionId = getAuthorizedInstitutionId(req);
    if (lesson.course?.institutionId && (!institutionId || lesson.course.institutionId !== institutionId)) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    if (requesterRole === 'TEACHER' && lesson.course?.teacherId !== requesterId) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    
    // Auth check
    const isEnrolled = await checkUserEnrollment(req.user, lesson.courseId);
    if (!isEnrolled) return res.status(403).json({ message: 'Not enrolled in this course' });
    
    if (!isStaff) {
      lesson.quizzes = sanitizeQuizzesForStudent(lesson.quizzes);
      // BRD FR-04, FR-05, FR-07: Enforce server-side visibility, scheduled publishing, and prerequisite exam gating
      const evalResult = await evaluateLessonAccessForStudent(lesson, req.user!.userId);
      if (evalResult.accessState === 'HIDDEN') {
        return res.status(403).json({ message: 'Lesson is currently hidden', code: 'LESSON_HIDDEN' });
      }
      if (evalResult.accessState === 'SCHEDULED') {
        return res.status(200).json(sanitizeLessonForStudentResponse(evalResult.sanitizedLesson));
      }
      if (evalResult.accessState === 'PREREQUISITE_LOCKED') {
        return res.status(403).json({
          message: 'Prerequisite assessment must be passed before accessing this lesson',
          code: 'PREREQUISITE_EXAM_REQUIRED',
          lesson: sanitizeLessonForStudentResponse(evalResult.sanitizedLesson),
        });
      }
    }

    // Canonical source consistency check for active HLS media
    const hlsMasterKey = await resolveLessonHlsMasterKey(lesson);
    (lesson as any).hasActiveHls = Boolean(hlsMasterKey);

    // Phase 2.4.2 / 2.4.3 (MEDIUM-5): Never expose raw Google Drive URLs, internal upload paths,
    // or activeMedia internal metadata to students.
    if (!isStaff) {
      return res.json(sanitizeLessonForStudentResponse(lesson));
    }

    res.json(lesson);
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching lesson details' });
  }
};

export const getCourseDetails = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { role: requesterRole, userId: requesterId, isPrimaryManager } = getRequesterInfo(req);
    const isStudent =
      requesterRole === 'ONLINE_STUDENT' ||
      requesterRole === 'CENTER_STUDENT' ||
      requesterRole === 'STUDENT';
    const isStaff = requesterRole === 'TEACHER' || isPrimaryManager;

    // HIGH-01: Explicit allowlist — prevent PARENT, ACCOUNTANT, non-PM ADMIN from reading raw course URLs and all students' progress
    if (!isStudent && !isStaff) {
      return res.status(403).json({ message: 'Forbidden: Role is not authorized to access course details' });
    }

    const course = await (db as any).course.findUnique({
      where: { id },
      include: {
        lessons: {
          where: { deletedAt: null },
          orderBy: [{ order: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            title: true,
            order: true,
            videoUrl: true,
            homeworkVideoUrl: true,
            pdfUrl: true,
            isPublished: true,
            scheduledPublishAt: true,
            prerequisiteAssessmentId: true,
            prerequisitePassingScore: true,
            deletedAt: true,
            activeMediaId: true,
            activeMedia: { select: { status: true, canonicalSource: true, masterPlaylistKey: true } },
            courseId: true,
            createdAt: true,
            publishedAt: true,
            updatedAt: true,
            quizzes: true,
            progress: isStudent && requesterId ? {
              where: { studentId: requesterId }
            } : false
          }
        },
        teacher: { select: { id: true, name: true, email: true, institutionId: true, branchId: true } },
        _count: {
          select: { lessons: true, enrollments: true, exams: true, homeworks: true }
        }
      }
    });
    if (!course) return res.status(404).json({ message: 'Course not found' });

    // Fail-closed Tenant Isolation Guard (no email or super-admin bypasses)
    const institutionId = getAuthorizedInstitutionId(req);

    if (course.institutionId) {
      if (!institutionId || course.institutionId !== institutionId) {
        return res.status(403).json({ message: 'Forbidden' });
      }
    } else {
      // Legacy unscoped course (institutionId is null):
      // Fail closed for managers (historical ownership stability: teacher transfers never transfer legacy course ownership).
      // Only the verified creator teacher can access their unmigrated legacy course.
      const isOwnerTeacher = requesterRole === 'TEACHER' && course.teacherId === requesterId;
      if (!isOwnerTeacher) {
        return res.status(403).json({ message: 'Forbidden: Unscoped legacy course is only accessible by verified creator teacher' });
      }
    }

    // Role-specific check: non-owner teachers cannot view unpublished courses
    if (requesterRole === 'TEACHER' && course.teacherId !== requesterId && course.status !== 'PUBLISHED') {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // Auth check (Admins and course owner teachers can view without enrollment)
    if (isStudent) {
      const student = await db.user.findUnique({ where: { id: requesterId } });
      if (student?.country && student.educationLevel && student.gradeLevel && course.country && course.educationLevel && course.gradeLevel) {
        if (student.country !== course.country || student.educationLevel !== course.educationLevel || student.gradeLevel !== course.gradeLevel) {
          return res.status(403).json({ message: 'Academic level mismatch. You cannot view this course.' });
        }
      } else if (student?.academicLevel && course.academicLevel && student.academicLevel !== course.academicLevel) {
        return res.status(403).json({ message: 'Academic level mismatch. You cannot view this course.' });
      }
      const isEnrolled = await checkUserEnrollment(req.user, id);
      if (!isEnrolled) return res.status(403).json({ message: 'Not enrolled in this course' });
    }

    const mappedLessonsRaw = await Promise.all((course.lessons || []).map(async (lesson: any) => {
      const studentProgress = Array.isArray(lesson.progress) ? lesson.progress[0] : (lesson.progress || null);
      const isCompleted = !!(
        studentProgress?.watched ||
        studentProgress?.status === 'COMPLETED' ||
        (studentProgress?.progress && studentProgress.progress >= 90)
      );

      if (isStudent && requesterId) {
        const evalRes = await evaluateLessonAccessForStudent(lesson, requesterId);
        if (!evalRes.visible || !evalRes.sanitizedLesson) {
          return null;
        }
        if (evalRes.accessState !== 'AVAILABLE') {
          return sanitizeLessonForStudentResponse({
            ...evalRes.sanitizedLesson,
            hasActiveHls: false,
            completed: false,
            progress: null,
            quizzes: [],
          });
        }
      }

      const driveFileId = extractDriveFileId(lesson.videoUrl);
      const isDriveHlsActive = Boolean(
        driveFileId &&
        lesson.activeMediaId &&
        lesson.activeMedia?.status === 'COMPLETED' &&
        lesson.activeMedia?.canonicalSource === `gdrive:${driveFileId}` &&
        lesson.activeMedia?.masterPlaylistKey
      );
      const isDirectHls = Boolean(
        lesson.videoUrl &&
        (lesson.videoUrl.includes('/hls/') || lesson.videoUrl.includes('master.m3u8') || lesson.videoUrl.startsWith('videos/'))
      );

      const baseMapped: any = {
        ...lesson,
        accessState: 'AVAILABLE',
        isLocked: false,
        hasActiveHls: isDriveHlsActive || isDirectHls,
        completed: isCompleted,
        progress: studentProgress || null,
        quizzes: !isStaff
          ? sanitizeQuizzesForStudent(lesson.quizzes)
          : lesson.quizzes
      };
      if (!isStaff) {
        return sanitizeLessonForStudentResponse(baseMapped);
      }
      return baseMapped;
    }));
    const mappedLessons = mappedLessonsRaw.filter(Boolean);
    const totalLessons = mappedLessons.length;
    const completedLessons = mappedLessons.filter((l: any) => Boolean(l.completed)).length;

    const completionPercentage = totalLessons > 0
      ? Math.min(100, Math.max(0, Math.round((completedLessons / totalLessons) * 100)))
      : 0;

    res.json({
      ...course,
      _count: {
        ...(course._count || {}),
        lessons: totalLessons
      },
      lessons: mappedLessons,
      totalLessons,
      completedLessons,
      completionPercentage,
      stats: {
        totalLessons,
        completedLessons,
        completionPercentage
      }
    });
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching course details', error: error.message });
  }
};

export const getStudentCourseStats = async (req: AuthRequest, res: Response) => {
  try {
    const studentId = req.user?.userId;
    if (!studentId) return res.status(401).json({ message: 'Unauthorized' });
    const callerRole = String(req.user?.role || '').toUpperCase();
    if (!['ONLINE_STUDENT', 'CENTER_STUDENT', 'STUDENT'].includes(callerRole)) {
      return res.status(403).json({ message: 'Forbidden: Only student accounts can self-enroll in courses' });
    }

    const enrollments = await db.courseEnrollment.findMany({
      where: { studentId },
      include: {
        course: {
          include: {
            lessons: {
              select: {
                id: true,
                progress: {
                  where: { studentId }
                }
              }
            }
          }
        }
      }
    });

    let totalLessons = 0;
    let completedLessons = 0;

    for (const enrollment of enrollments) {
      if (enrollment.course?.lessons) {
        for (const lesson of enrollment.course.lessons) {
          totalLessons++;
          const p = lesson.progress?.[0];
          if (p?.watched || p?.status === 'COMPLETED' || (p?.progress && p.progress >= 90)) {
            completedLessons++;
          }
        }
      }
    }

    const completionPercentage = totalLessons > 0
      ? Math.min(100, Math.max(0, Math.round((completedLessons / totalLessons) * 100)))
      : 0;

    res.json({
      totalLessons,
      completedLessons,
      completionPercentage,
      enrolledCoursesCount: enrollments.length
    });
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching student course stats', error: error.message });
  }
};

export const createCourse = async (req: AuthRequest, res: Response) => {
  try {
    const data = courseCreateSchema.parse(req.body);
    const { role: requesterRole, userId: requesterId, isManagerOrAdmin, isPrimaryManager } = getRequesterInfo(req);
    
    if (!requesterId) return res.status(401).json({ message: 'Unauthorized' });

    // Phase 2.6.1 (POLICY 08): Strictly restrict course pricing authority to canonical Primary Manager
    if (req.body?.price !== undefined && !isPrimaryManager) {
      return res.status(403).json({
        message: 'Forbidden: Only Primary Manager may set or modify course pricing',
        code: 'COURSE_PRICING_PRIMARY_MANAGER_ONLY',
      });
    }

    let teacherId = requesterId;
    if (isManagerOrAdmin && data.teacherId) {
      teacherId = data.teacherId;
    }

    // Explicit teacher existence/role validation
    const teacher = await db.user.findUnique({
      where: { id: teacherId },
      select: { id: true, role: true, institutionId: true, branchId: true }
    });
    if (!teacher) {
      return res.status(400).json({ message: 'المعلم غير موجود' }); // Teacher not found
    }
    if (teacher.role !== 'TEACHER' && teacher.role !== 'ADMIN' && teacher.role !== 'PRIMARY_MANAGER') {
      return res.status(403).json({ message: 'المستخدم ليس معلماً' }); // User is not a teacher
    }

    const tenantContext = (req as any).tenantContext;
    const authoritativeInstitutionId = getAuthorizedInstitutionId(req);

    // Cross-tenant validation: If manager is assigning a teacher, teacher must belong to the same institution
    if (isManagerOrAdmin) {
      if (!authoritativeInstitutionId) {
        return res.status(403).json({ message: 'Forbidden: Manager must belong to an institution' });
      }
      if (!teacher.institutionId || teacher.institutionId !== authoritativeInstitutionId) {
        return res.status(403).json({ message: 'Forbidden: Cannot create course for teacher from another institution or without institution assignment' });
      }
    }

    // Fail closed if teacher is attempting to create course outside their assigned institution
    if (!isManagerOrAdmin && authoritativeInstitutionId && teacher.institutionId && authoritativeInstitutionId !== teacher.institutionId) {
      return res.status(403).json({ message: 'Forbidden: Cannot create course outside your assigned institution' });
    }

    // Inherit verified institution:
    // If teacher has assigned institution, course MUST inherit it so it never gets orphaned.
    const institutionId = authoritativeInstitutionId || tenantContext?.institutionId || teacher.institutionId || null;
    const branchId = (isManagerOrAdmin && data.branchId) ? data.branchId : (tenantContext?.branchId || teacher.branchId || null);

    // Branch Ownership Validation (Phase B)
    if (branchId) {
      const isBranchValid = await validateBranchOwnership(branchId, institutionId);
      if (!isBranchValid) {
        return res.status(400).json({ message: 'الفرع المحدد غير تابع لهذه المؤسسة أو غير متاح' });
      }
    }

    const course = await db.course.create({
      data: {
        title: data.title,
        order: data.order ?? 0,
        description: data.description,
        category: data.category,
        price: data.price,
        status: data.status,
        teacherId,
        institutionId,
        branchId,
        academicLevel: data.academicLevel as any,
        country: (data.country || null) as any,
        educationLevel: (data.educationLevel || null) as any,
        gradeLevel: (data.gradeLevel || null) as any
      }
    });
    res.status(201).json(course);
  } catch (error: any) {
    if (error instanceof z.ZodError) return res.status(400).json({ errors: error.errors });
    if (error.code === 'P2003') {
      return res.status(400).json({ message: 'البيانات المرتبطة غير صحيحة (مثل: المعلم غير موجود)' });
    }
    res.status(500).json({ message: 'Error creating course', error: error.message });
  }
};

export const updateCourse = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const data = courseUpdateSchema.parse(req.body);
    const { role: requesterRole, userId: requesterId, isManagerOrAdmin } = getRequesterInfo(req);

    const course = await db.course.findUnique({
      where: { id },
      include: {
        teacher: { select: { id: true, name: true, institutionId: true, branchId: true } }
      }
    });
    if (!course) return res.status(404).json({ message: 'Course not found' });

    // Fail-closed Tenant Isolation Guard
    const tenantContext = (req as any).tenantContext;
    const authoritativeInstitutionId = getAuthorizedInstitutionId(req);
    if (course.institutionId) {
      if (!authoritativeInstitutionId || course.institutionId !== authoritativeInstitutionId) {
        return res.status(403).json({ message: 'Forbidden' });
      }
    } else {
      // Legacy unscoped course: only creator teacher
      const isOwnerTeacher = requesterRole === 'TEACHER' && course.teacherId === requesterId;
      if (!isOwnerTeacher) {
        return res.status(403).json({ message: 'Forbidden: Unscoped legacy course is only modifiable by creator teacher' });
      }
    }

    if (!isManagerOrAdmin && course.teacherId !== requesterId) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // Phase 2.6.1 (POLICY 08): Strictly restrict course pricing mutations to canonical Primary Manager
    const { isPrimaryManager } = getRequesterInfo(req);
    if ((req.body?.price !== undefined || data.price !== undefined) && !isPrimaryManager) {
      return res.status(403).json({
        message: 'Forbidden: Only Primary Manager may set or modify course pricing',
        code: 'COURSE_PRICING_PRIMARY_MANAGER_ONLY',
      });
    }

    if (isManagerOrAdmin && data.teacherId) {
      const teacher = await db.user.findUnique({ where: { id: data.teacherId } });
      if (!teacher) {
        return res.status(400).json({ message: 'المعلم غير موجود' });
      }
      if (teacher.role !== 'TEACHER' && teacher.role !== 'ADMIN' && teacher.role !== 'PRIMARY_MANAGER') {
        return res.status(403).json({ message: 'المستخدم ليس معلماً' });
      }
      if (!authoritativeInstitutionId) {
        return res.status(403).json({ message: 'Forbidden: Manager must belong to an institution' });
      }
      if (!teacher.institutionId || teacher.institutionId !== authoritativeInstitutionId) {
        return res.status(403).json({ message: 'Forbidden: Cannot assign teacher from another institution or without institution assignment' });
      }
    }

    // Branch Ownership Validation on Update (Phase C)
    if (isManagerOrAdmin && data.branchId !== undefined) {
      if (data.branchId !== null) {
        // Authoritative institution for this course and tenant context
        const branchValidationInstId = authoritativeInstitutionId || course.institutionId || null;
        const isBranchValid = await validateBranchOwnership(data.branchId, branchValidationInstId);
        if (!isBranchValid) {
          return res.status(400).json({ message: 'الفرع المحدد غير تابع لهذه المؤسسة أو غير متاح' });
        }
      }
      // If data.branchId === null: legitimate explicit branch removal, allowed without branch lookup
    }

    const updatedCourse = await db.course.update({
      where: { id },
      data: {
        ...(data.title && { title: data.title }),
        ...(data.order !== undefined && { order: data.order }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.category !== undefined && { category: data.category }),
        ...(isPrimaryManager && data.price !== undefined && { price: data.price }),
        ...(data.status !== undefined && {
          status: data.status,
          deletedAt: data.status === 'ARCHIVED' ? new Date() : null
        }),
        ...(data.academicLevel !== undefined && { academicLevel: data.academicLevel as any }),
        ...(data.country !== undefined && { country: data.country as any }),
        ...(data.educationLevel !== undefined && { educationLevel: data.educationLevel as any }),
        ...(data.gradeLevel !== undefined && { gradeLevel: data.gradeLevel as any }),
        ...(isManagerOrAdmin && data.branchId !== undefined && { branchId: data.branchId }),
        ...(isManagerOrAdmin && data.teacherId && { teacherId: data.teacherId })
      }
    });

    res.json(updatedCourse);
  } catch (error: any) {
    if (error instanceof z.ZodError) return res.status(400).json({ errors: error.errors });
    if (error.code === 'P2003') {
      return res.status(400).json({ message: 'البيانات المرتبطة غير صحيحة (مثل: المعلم غير موجود)' });
    }
    res.status(500).json({ message: 'Error updating course', error: error.message });
  }
};

export const createLesson = async (req: AuthRequest, res: Response) => {
  try {
    const data = lessonCreateSchema.parse(req.body);
    
    // Authorization Check: Does the teacher own this course?
    const course = await db.course.findUnique({
      where: { id: data.courseId }
    });

    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }

    const { role: requesterRole, userId: requesterId, isManagerOrAdmin } = getRequesterInfo(req);
    const authoritativeInstitutionId = getAuthorizedInstitutionId(req);
    if (course.institutionId) {
      if (!authoritativeInstitutionId || course.institutionId !== authoritativeInstitutionId) {
        return res.status(403).json({ message: 'Forbidden' });
      }
    } else if (isManagerOrAdmin || course.teacherId !== requesterId) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    if (!isManagerOrAdmin && course.teacherId !== requesterId) {
      return res.status(403).json({ message: 'Forbidden: You do not own this course' });
    }

    // BRD FR-07: Validate prerequisiteAssessmentId belongs to the same institution (fail closed if institutionId missing)
    if (data.prerequisiteAssessmentId) {
      if (!course.institutionId) {
        return res.status(400).json({ message: 'Cannot attach prerequisite assessment to an unscoped course' });
      }
      const prereq = await db.assessment.findFirst({
        where: { id: data.prerequisiteAssessmentId, course: { institutionId: course.institutionId } },
        select: { id: true },
      });
      if (!prereq) {
        return res.status(400).json({ message: 'Invalid prerequisiteAssessmentId for this institution' });
      }
    }

    const lesson = await (db as any).lesson.create({
      data: {
        title: data.title,
        order: data.order ?? 0,
        videoUrl: data.videoUrl ?? null,
        homeworkVideoUrl: data.homeworkVideoUrl ?? null,
        pdfUrl: data.pdfUrl ?? data.fileUrl ?? null,
        isPublished: data.isPublished ?? true,
        scheduledPublishAt: data.scheduledPublishAt ? new Date(data.scheduledPublishAt) : null,
        prerequisiteAssessmentId: data.prerequisiteAssessmentId ?? null,
        prerequisitePassingScore: data.prerequisitePassingScore !== undefined && data.prerequisitePassingScore !== null
          ? Number(data.prerequisitePassingScore).toFixed(2)
          : null,
        courseId: data.courseId,
        ...(data.quizzes && data.quizzes.length > 0 && {
          quizzes: {
            create: data.quizzes.map(q => ({
              timestampSec: q.timestampSec,
              question: q.question,
              options: q.options,
              correctAnswer: q.correctAnswer
            }))
          }
        })
      }
    });

    if (data.videoUrl && isGoogleDriveUrl(data.videoUrl)) {
      try {
        await requestDriveIngestion({
          lessonId: lesson.id,
          videoUrl: data.videoUrl,
          requesterId: req.user?.userId,
          requesterRole
        });
      } catch (ingestErr: any) {
        logger.warn(`[Drive Ingestion] Failed to enqueue on createLesson: ${ingestErr.message}`);
      }
    }

    // BRD Link Security & HIGH-06: NEVER leak protected URLs or hidden/future-scheduled lesson existence over Socket.IO or push notifications
    const isFutureScheduled = Boolean(lesson.scheduledPublishAt && new Date(lesson.scheduledPublishAt).getTime() > Date.now());
    const isRestrictedForStudents =
      lesson.isPublished === false ||
      isFutureScheduled ||
      Boolean(lesson.prerequisiteAssessmentId);
    if (lesson.isPublished !== false) {
      io.to(`course:${lesson.courseId}`).emit('lesson_created', isRestrictedForStudents
        ? { id: lesson.id, title: lesson.title, order: lesson.order, courseId: lesson.courseId, scheduledPublishAt: lesson.scheduledPublishAt }
        : {
            id: lesson.id,
            title: lesson.title,
            order: lesson.order,
            courseId: lesson.courseId,
            isPublished: lesson.isPublished,
            scheduledPublishAt: lesson.scheduledPublishAt,
          });
    }
    
    if (lesson.isPublished !== false && !isFutureScheduled) {
      const { notifyCourseStudents } = await import('../utils/notification.helper.js');
      await notifyCourseStudents(lesson.courseId, 'درس جديد', `تمت إضافة درس جديد: ${lesson.title}`);
    }

    res.status(201).json(lesson);
  } catch (error: any) {
    if (error instanceof z.ZodError) return res.status(400).json({ errors: error.errors });
    res.status(500).json({ message: 'Error creating lesson', error: error.message });
  }
};

export const updateLesson = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const data = lessonUpdateSchema.parse(req.body);
    
    const lesson = await db.lesson.findUnique({
      where: { id },
      select: { id: true, courseId: true, videoUrl: true, course: { select: { teacherId: true, institutionId: true } } }
    });

    if (!lesson) {
      return res.status(404).json({ message: 'Lesson not found' });
    }

    const { role: requesterRole, userId: requesterId, isManagerOrAdmin } = getRequesterInfo(req);
    const authoritativeInstitutionId = getAuthorizedInstitutionId(req);
    if (lesson.course?.institutionId) {
      if (!authoritativeInstitutionId || lesson.course.institutionId !== authoritativeInstitutionId) {
        return res.status(403).json({ message: 'Forbidden' });
      }
    } else if (isManagerOrAdmin || lesson.course?.teacherId !== requesterId) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    if (!isManagerOrAdmin && lesson.course?.teacherId !== requesterId) {
      return res.status(403).json({ message: 'Forbidden: You do not own this lesson' });
    }

    // HIGH-04: Validate prerequisiteAssessmentId belongs to the same institution during update as well
    if (data.prerequisiteAssessmentId) {
      if (!lesson.course?.institutionId) {
        return res.status(400).json({ message: 'Cannot attach prerequisite assessment to an unscoped course' });
      }
      const prereq = await db.assessment.findFirst({
        where: { id: data.prerequisiteAssessmentId, course: { institutionId: lesson.course.institutionId } },
        select: { id: true },
      });
      if (!prereq) {
        return res.status(400).json({ message: 'Invalid prerequisiteAssessmentId for this institution' });
      }
    }

    // LOW-04 / MED-05: Validate quiz ownership BEFORE writing any scalar lesson fields so unauthorized quiz IDs never cause partial persistence
    let existingQuizzesForUpdate: any[] = [];
    if (data.quizzes) {
      existingQuizzesForUpdate = await db.lessonQuiz.findMany({ where: { lessonId: id } });
      const existingQuizIdSet = new Set(existingQuizzesForUpdate.map(q => q.id));
      for (const q of data.quizzes) {
        if (q.id && !existingQuizIdSet.has(q.id)) {
          return res.status(403).json({ message: 'Forbidden: Quiz does not belong to this lesson' });
        }
      }
    }

    const updatedLesson = await (db as any).lesson.update({
      where: { id },
      data: {
        ...(data.title && { title: data.title }),
        ...(data.order !== undefined && { order: data.order }),
        ...(data.videoUrl !== undefined && { videoUrl: data.videoUrl }),
        ...(data.homeworkVideoUrl !== undefined && { homeworkVideoUrl: data.homeworkVideoUrl }),
        ...(data.pdfUrl !== undefined ? { pdfUrl: data.pdfUrl } : (data.fileUrl !== undefined && { pdfUrl: data.fileUrl })),
        ...(data.isPublished !== undefined && { isPublished: data.isPublished }),
        ...(data.scheduledPublishAt !== undefined && { scheduledPublishAt: data.scheduledPublishAt ? new Date(data.scheduledPublishAt) : null }),
        ...(data.prerequisiteAssessmentId !== undefined && { prerequisiteAssessmentId: data.prerequisiteAssessmentId }),
        ...(data.prerequisitePassingScore !== undefined && {
          prerequisitePassingScore: data.prerequisitePassingScore !== null ? Number(data.prerequisitePassingScore).toFixed(2) : null,
        }),
      }
    });

    if (data.videoUrl !== undefined && data.videoUrl !== lesson.videoUrl) {
      if (data.videoUrl && isGoogleDriveUrl(data.videoUrl)) {
        try {
          await requestDriveIngestion({
            lessonId: id,
            videoUrl: data.videoUrl,
            requesterId: req.user?.userId,
            requesterRole
          });
        } catch (ingestErr: any) {
          logger.warn(`[Drive Ingestion] Failed to enqueue on updateLesson: ${ingestErr.message}`);
        }
      } else if (data.videoUrl && isYouTubeUrl(data.videoUrl)) {
        await db.lesson.update({
          where: { id },
          data: { activeMediaId: null }
        });
      }
    }

    if (data.quizzes) {
      const existingQuizzes = existingQuizzesForUpdate;
      const newQuizIds = data.quizzes.filter(q => q.id).map(q => q.id);
      const quizzesToDelete = existingQuizzes.filter(q => !newQuizIds.includes(q.id));
      
      if (quizzesToDelete.length > 0) {
        await db.lessonQuiz.deleteMany({
          where: { id: { in: quizzesToDelete.map(q => q.id) }, lessonId: id }
        });
      }
      
      for (const q of data.quizzes) {
        if (q.id) {
           await db.lessonQuiz.update({
             where: { id: q.id },
             data: {
               timestampSec: q.timestampSec,
               question: q.question,
               options: q.options,
               correctAnswer: q.correctAnswer
             }
           });
        } else {
           await db.lessonQuiz.create({
             data: {
               lessonId: id,
               timestampSec: q.timestampSec,
               question: q.question,
               options: q.options,
               correctAnswer: q.correctAnswer
             }
           });
        }
      }
    }

    res.json(updatedLesson);
  } catch (error: any) {
    if (error instanceof z.ZodError) return res.status(400).json({ errors: error.errors });
    res.status(500).json({ message: 'Error updating lesson', error: error.message });
  }
};

export const deleteCourse = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { role: requesterRole, userId: requesterId, isManagerOrAdmin } = getRequesterInfo(req);

    const course = await db.course.findUnique({
      where: { id },
      include: {
        teacher: { select: { id: true, name: true, institutionId: true, branchId: true } },
        _count: {
          select: { enrollments: true, lessons: true, exams: true, homeworks: true, assessments: true }
        }
      }
    });
    if (!course) return res.status(404).json({ message: 'الدورة غير موجودة أو تم حذفها بالفعل' });

    let authoritativeInstitutionId = getAuthorizedInstitutionId(req);
    // If the requester is the course creator teacher, resolve institution from verified teacher profile if token lacked it
    if (!authoritativeInstitutionId && course.teacherId === requesterId) {
      authoritativeInstitutionId = course.teacher?.institutionId || null;
    }

    if (course.institutionId) {
      if (isManagerOrAdmin) {
        if (!authoritativeInstitutionId || course.institutionId !== authoritativeInstitutionId) {
          return res.status(403).json({ message: 'غير مصرح لك بإدارة دورات تابعة لمؤسسة أخرى' });
        }
      } else {
        // Teacher deleting their own course
        if (course.teacherId !== requesterId) {
          return res.status(403).json({ message: 'غير مصرح لك بحذف أو أرشفة دورة معلم آخر' });
        }
        if (!authoritativeInstitutionId || course.institutionId !== authoritativeInstitutionId) {
          return res.status(403).json({ message: 'غير مصرح لك بإدارة دورات تابعة لمؤسسة أخرى' });
        }
      }
    } else {
      // Legacy unscoped course: only creator teacher
      if (course.teacherId !== requesterId) {
        return res.status(403).json({ message: 'غير مصرح لك بإدارة هذه الدورة' });
      }
    }

    if (!isManagerOrAdmin && course.teacherId !== requesterId) {
      return res.status(403).json({ message: 'غير مصرح لك بحذف أو أرشفة دورة معلم آخر' });
    }

    const hasDependencies = (course._count?.enrollments || 0) > 0 ||
      (course._count?.lessons || 0) > 0 ||
      (course._count?.exams || 0) > 0 ||
      (course._count?.homeworks || 0) > 0 ||
      (course._count?.assessments || 0) > 0;

    await db.course.update({
      where: { id },
      data: {
        status: 'ARCHIVED',
        deletedAt: new Date()
      }
    });

    io.to(`course:${id}`).emit('course_archived', id);
    io.to(`course:${id}`).emit('course_deleted', id);

    if (hasDependencies) {
      return res.json({
        message: 'تمت أرشفة الدورة بنجاح للحفاظ على سجلات الطلاب والدروس المرتبطة',
        action: 'ARCHIVED'
      });
    }

    res.json({
      message: 'تمت أرشفة الدورة وحذفها بنجاح',
      action: 'DELETED'
    });
  } catch (error: any) {
    res.status(500).json({ message: 'حدث خطأ أثناء معالجة طلب حذف أو أرشفة الدورة' });
  }
};

export const restoreCourse = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { role: requesterRole, userId: requesterId, isManagerOrAdmin } = getRequesterInfo(req);

    const course = await db.course.findUnique({
      where: { id },
      include: {
        teacher: { select: { id: true, name: true, institutionId: true, branchId: true } }
      }
    });
    if (!course) return res.status(404).json({ message: 'الدورة غير موجودة' });

    let authoritativeInstitutionId = getAuthorizedInstitutionId(req);
    // If the requester is the course creator teacher, resolve institution from verified teacher profile if token lacked it
    if (!authoritativeInstitutionId && course.teacherId === requesterId) {
      authoritativeInstitutionId = course.teacher?.institutionId || null;
    }

    if (course.institutionId) {
      if (isManagerOrAdmin) {
        if (!authoritativeInstitutionId || course.institutionId !== authoritativeInstitutionId) {
          return res.status(403).json({ message: 'غير مصرح لك بإدارة دورات تابعة لمؤسسة أخرى' });
        }
      } else {
        // Teacher restoring their own course
        if (course.teacherId !== requesterId) {
          return res.status(403).json({ message: 'غير مصرح لك باستعادة دورة معلم آخر' });
        }
        if (!authoritativeInstitutionId || course.institutionId !== authoritativeInstitutionId) {
          return res.status(403).json({ message: 'غير مصرح لك بإدارة دورات تابعة لمؤسسة أخرى' });
        }
      }
    } else {
      // Legacy unscoped course: only creator teacher
      if (course.teacherId !== requesterId) {
        return res.status(403).json({ message: 'غير مصرح لك بإدارة هذه الدورة' });
      }
    }

    if (!isManagerOrAdmin && course.teacherId !== requesterId) {
      return res.status(403).json({ message: 'غير مصرح لك باستعادة دورة معلم آخر' });
    }

    if (course.status !== 'ARCHIVED' && !course.deletedAt) {
      return res.status(400).json({ message: 'الدورة نشطة بالفعل وليست مؤرشفة' });
    }

    // Always restore safely to DRAFT so the teacher/manager reviews before publishing
    const restoredCourse = await db.course.update({
      where: { id },
      data: {
        status: 'DRAFT',
        deletedAt: null
      }
    });

    io.to(`course:${id}`).emit('course_restored', id);
    io.emit('course_updated', { id, status: 'DRAFT' });

    return res.json({
      message: 'تمت استعادة الدورة بنجاح كمسودة. يمكنك مراجعتها وتفعيلها متى شئت.',
      action: 'RESTORED',
      course: restoredCourse
    });
  } catch (error: any) {
    res.status(500).json({ message: 'حدث خطأ أثناء معالجة طلب استعادة الدورة' });
  }
};

export const deleteLesson = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { role: requesterRole, userId: requesterId, isManagerOrAdmin } = getRequesterInfo(req);

    const lesson = await db.lesson.findUnique({
      where: { id },
      select: { id: true, courseId: true, course: { select: { teacherId: true, institutionId: true } } }
    });
    if (!lesson) return res.status(404).json({ message: 'Lesson not found' });

    const authoritativeInstitutionId = getAuthorizedInstitutionId(req);
    if (lesson.course?.institutionId) {
      if (!authoritativeInstitutionId || lesson.course.institutionId !== authoritativeInstitutionId) {
        return res.status(403).json({ message: 'Forbidden' });
      }
    } else if (isManagerOrAdmin || lesson.course?.teacherId !== requesterId) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    if (!isManagerOrAdmin && lesson.course?.teacherId !== requesterId) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // MED-08: Soft-delete lesson to preserve historical CenterHomeworkRecord entries instead of cascading delete
    await (db as any).lesson.update({
      where: { id },
      data: { deletedAt: new Date(), isPublished: false }
    });
    io.to(`course:${lesson.courseId}`).emit('lesson_deleted', id);
    res.json({ message: 'Lesson archived successfully' });
  } catch (error: any) {
    res.status(500).json({ message: 'Error deleting lesson', error: error.message });
  }
};

export const updateVideoProgress = async (req: AuthRequest, res: Response) => {
  try {
    const { id: lessonId } = req.params;
    const { progress, watched, lastTimestamp } = req.body;
    const { role: requesterRole, userId: studentId, isPrimaryManager } = getRequesterInfo(req);
    const isStaff = requesterRole === 'TEACHER' || isPrimaryManager;

    if (!studentId) return res.status(401).json({ message: 'Unauthorized' });

    // Phase 2.4.2 (MEDIUM-3): Validate numeric bounds before persisting progress
    if (progress !== undefined) {
      if (typeof progress !== 'number' || !Number.isFinite(progress) || progress < 0 || progress > 100) {
        return res.status(400).json({ message: 'Invalid progress value (must be between 0 and 100)' });
      }
    }
    if (lastTimestamp !== undefined) {
      if (typeof lastTimestamp !== 'number' || !Number.isFinite(lastTimestamp) || lastTimestamp < 0 || lastTimestamp > 604800) {
        return res.status(400).json({ message: 'Invalid lastTimestamp value' });
      }
    }
    if (watched !== undefined && typeof watched !== 'boolean') {
      return res.status(400).json({ message: 'Invalid watched value' });
    }

    // Verify lesson existence, tenant isolation, enrollment, and FR-04/FR-05/FR-07 access state
    const lesson = await (db as any).lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        courseId: true,
        deletedAt: true,
        isPublished: true,
        scheduledPublishAt: true,
        prerequisiteAssessmentId: true,
        prerequisitePassingScore: true,
        course: { select: { institutionId: true, teacherId: true } },
      },
    });
    if (!lesson || lesson.deletedAt) return res.status(404).json({ message: 'Lesson not found' });

    const institutionId = getAuthorizedInstitutionId(req);
    if (lesson.course?.institutionId && (!institutionId || lesson.course.institutionId !== institutionId)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    const isEnrolled = await checkUserEnrollment(req.user, lesson.courseId);
    if (!isEnrolled) return res.status(403).json({ message: 'Forbidden: You are not enrolled in this course' });

    if (!isStaff || (requesterRole === 'TEACHER' && lesson.course?.teacherId !== studentId)) {
      const evalRes = await evaluateLessonAccessForStudent(lesson, studentId);
      if (evalRes.accessState !== 'AVAILABLE') {
        return res.status(403).json({
          message: 'Lesson is not currently available',
          code: evalRes.accessState === 'PREREQUISITE_LOCKED' ? 'PREREQUISITE_EXAM_REQUIRED' : `LESSON_${evalRes.accessState}`,
        });
      }
    }

    // Strict Completion Validation
    let finalWatched = false;
    if (watched) {
      const allQuizzes = await db.lessonQuiz.findMany({ where: { lessonId } });
      const currentProgress = await db.videoProgress.findUnique({
        where: { studentId_lessonId: { studentId, lessonId } }
      });
      const answeredQuizzes = Array.isArray(currentProgress?.answeredQuizzes) ? currentProgress?.answeredQuizzes as string[] : [];
      const allAnswered = allQuizzes.every(q => answeredQuizzes.includes(q.id));
      if (allAnswered) {
        finalWatched = true;
      }
    }

    const now = new Date();
    const videoProgress = await db.videoProgress.upsert({
      where: {
        studentId_lessonId: {
          studentId,
          lessonId
        }
      },
      update: {
        ...(progress !== undefined ? { progress } : {}),
        ...(finalWatched ? {
          watched: true,
          status: 'COMPLETED',
          completedAt: now,
          completionSource: 'VIDEO_PLAYER'
        } : (progress && progress > 0 ? { status: 'IN_PROGRESS' } : {})),
        ...(lastTimestamp !== undefined ? { lastTimestamp } : {}),
        lastActivityAt: now,
        lastProgressUpdateAt: now,
        updatedAt: now
      },
      create: {
        studentId,
        lessonId,
        progress: progress || 0,
        watched: finalWatched,
        status: finalWatched ? 'COMPLETED' : (progress && progress > 0 ? 'IN_PROGRESS' : 'NOT_STARTED'),
        completedAt: finalWatched ? now : null,
        completionSource: finalWatched ? 'VIDEO_PLAYER' : 'NONE',
        lastTimestamp: lastTimestamp || 0,
        firstOpenedAt: now,
        firstActivityAt: now,
        lastActivityAt: now,
        lastProgressUpdateAt: now,
        answeredQuizzes: []
      }
    });

    res.json(videoProgress);
  } catch (error: any) {
    res.status(500).json({ message: 'Error updating video progress' });
  }
};

export const getVideoAnalytics = async (req: AuthRequest, res: Response) => {
  try {
    const { id: lessonId } = req.params;

    const lesson = await db.lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        title: true,
        videoUrl: true,
        courseId: true,
        publishedAt: true,
        course: {
          select: {
            id: true,
            title: true,
            status: true,
            teacherId: true,
            institutionId: true
          }
        }
      }
    });

    if (!lesson) {
      return res.status(404).json({ message: 'Lesson not found' });
    }

    const authoritativeInstitutionId = getAuthorizedInstitutionId(req);
    if (lesson.course.institutionId) {
      if (!authoritativeInstitutionId || lesson.course.institutionId !== authoritativeInstitutionId) {
        return res.status(403).json({ message: 'Forbidden' });
      }
    } else if (lesson.course.teacherId !== req.user?.userId) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    const requesterRole = (req.user?.role || '').toUpperCase();
    if (requesterRole !== 'ADMIN' && lesson.course.teacherId !== req.user?.userId) {
      return res.status(403).json({ message: 'Forbidden: You do not own this course' });
    }

    const analytics = await db.videoProgress.findMany({
      where: { lessonId },
      include: {
        student: { select: { id: true, name: true, email: true } }
      }
    });
    res.json(analytics);
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching video analytics', error: error.message });
  }
};

export const submitLessonQuiz = async (req: AuthRequest, res: Response) => {
  try {
    const { id: lessonId, quizId } = req.params;
    const { answer } = req.body;

    const lesson = await db.lesson.findUnique({
      where: { id: lessonId },
      select: { id: true, courseId: true }
    });
    if (!lesson) {
      return res.status(404).json({ message: 'Lesson not found' });
    }

    const isEnrolled = await checkUserEnrollment(req.user, lesson.courseId);
    if (!isEnrolled) {
      return res.status(403).json({ message: 'Forbidden: You are not enrolled in this course' });
    }
    
    const quiz = await db.lessonQuiz.findUnique({
      where: { id: quizId }
    });

    if (!quiz || quiz.lessonId !== lessonId) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    const passed = quiz.correctAnswer === answer;
    const score = passed ? 100 : 0;

    if (passed) {
      const studentId = req.user?.userId;
      if (studentId) {
        const progress = await db.videoProgress.findUnique({
          where: { studentId_lessonId: { studentId, lessonId } }
        });
        const answered = Array.isArray(progress?.answeredQuizzes) ? [...(progress.answeredQuizzes as string[])] : [];
        if (!answered.includes(quizId)) {
          answered.push(quizId);
          await db.videoProgress.upsert({
            where: { studentId_lessonId: { studentId, lessonId } },
            update: { answeredQuizzes: answered },
            create: { studentId, lessonId, answeredQuizzes: answered }
          });
        }
      }
    }

    res.json({ score, passed });
  } catch (error: any) {
    res.status(500).json({ message: 'Error submitting quiz', error: error.message });
  }
};

export const getUploads = async (req: AuthRequest, res: Response) => {
  try {
    const requesterRole = (req.user?.role || '').toUpperCase();
    const userId = req.user?.userId;
    const institutionId = getAuthorizedInstitutionId(req);
    
    let whereClause: any = {};
    if (requesterRole !== 'ADMIN' && requesterRole !== 'PRIMARY_MANAGER') {
      whereClause = { userId };
    } else {
      if (!institutionId) {
        return res.json([]);
      }
      whereClause = { user: { institutionId } };
    }

    const uploads = await db.videoUpload.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      take: 50
    });

    res.json(uploads);
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching uploads', error: error.message });
  }
};

const driveSessionCache = new Map<string, { directUrl: string; cookies: string; expiresAt: number }>();

function extractDriveFileId(url: string): string | null {
  if (!url) return null;
  const idMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
                  url.match(/[?&]id=([a-zA-Z0-9_-]+)/) ||
                  url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return idMatch ? idMatch[1] : null;
}

function isAllowedGoogleStreamUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'https:') return false;
    
    const hostname = parsed.hostname.toLowerCase();
    
    // Check for IP literal addresses or localhost
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '0.0.0.0' ||
      hostname.startsWith('10.') ||
      hostname.startsWith('192.168.') ||
      hostname.startsWith('169.254.') ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname)
    ) {
      return false;
    }

    // Explicitly allow legitimate Google Drive / Google content domains only
    const allowedExactHosts = [
      'drive.google.com',
      'docs.google.com',
      'drive.usercontent.google.com',
      'video.google.com'
    ];
    if (allowedExactHosts.includes(hostname)) return true;

    // Check *.googleusercontent.com or *.drive.google.com with strict subdomain dot
    if (hostname.endsWith('.googleusercontent.com') || hostname.endsWith('.drive.google.com') || hostname.endsWith('.docs.google.com')) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

function fetchHttps(targetUrl: string, headers: Record<string, string> = {}, maxRedirects = 5): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    if (!isAllowedGoogleStreamUrl(targetUrl)) {
      return reject(new Error('SSRF_BLOCKED: Untrusted or non-whitelisted streaming target URL.'));
    }

    https.get(targetUrl, { headers }, (res) => {
      const isRedirect = res.statusCode && [301, 302, 303, 307, 308].includes(res.statusCode);
      if (isRedirect && res.headers.location && maxRedirects > 0) {
        res.resume(); // discard redirected response body
        const nextUrl = new URL(res.headers.location, targetUrl).toString();

        if (!isAllowedGoogleStreamUrl(nextUrl)) {
          return reject(new Error('SSRF_BLOCKED: Redirected to untrusted destination.'));
        }

        let newHeaders = { ...headers };
        if (res.headers['set-cookie']) {
          const extraCookies = res.headers['set-cookie'].map((c: string) => c.split(';')[0]).join('; ');
          const currentCookies = newHeaders['Cookie'] || '';
          newHeaders['Cookie'] = currentCookies ? `${currentCookies}; ${extraCookies}` : extraCookies;
        }

        fetchHttps(nextUrl, newHeaders, maxRedirects - 1).then(resolve).catch(reject);
      } else {
        resolve(res);
      }
    }).on('error', reject);
  });
}

function readBodyText(stream: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    stream.on('data', chunk => data += chunk);
    stream.on('end', () => resolve(data));
    stream.on('error', reject);
  });
}

async function getDriveDirectSession(fileId: string) {
  const cached = driveSessionCache.get(fileId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const initUrl = `https://drive.usercontent.google.com/download?id=${fileId}&export=download`;
  const initialRes = await fetchHttps(initUrl, {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  }, 0);

  let cookies = initialRes.headers['set-cookie']
    ? initialRes.headers['set-cookie'].map((c: string) => c.split(';')[0]).join('; ')
    : '';

  let html = await readBodyText(initialRes);

  const uuidMatch = typeof html === 'string' ? html.match(/name="uuid"\s+value="([^"]+)"/) : null;
  const uuid = uuidMatch ? uuidMatch[1] : '';
  const confirmMatch = typeof html === 'string' ? html.match(/name="confirm"\s+value="([^"]+)"/) : null;
  const confirm = confirmMatch ? confirmMatch[1] : 't';

  const directUrl = `https://drive.usercontent.google.com/download?id=${fileId}&export=download&confirm=${confirm}${uuid ? '&uuid=' + uuid : ''}`;
  const session = {
    directUrl,
    cookies,
    expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutes cache
  };
  driveSessionCache.set(fileId, session);
  return session;
}

function normalizeRangeHeader(clientRange?: string, chunkSize: number = 2 * 1024 * 1024): string {
  if (!clientRange) {
    return `bytes=0-${chunkSize - 1}`;
  }
  const match = clientRange.trim().match(/^bytes=(\d+)-(\d*)$/);
  if (!match) {
    return `bytes=0-${chunkSize - 1}`;
  }
  const start = parseInt(match[1], 10);
  if (isNaN(start) || start < 0) {
    return `bytes=0-${chunkSize - 1}`;
  }
  if (match[2] && match[2].length > 0) {
    const end = parseInt(match[2], 10);
    if (!isNaN(end) && end >= start) {
      const maxChunk = 5 * 1024 * 1024;
      if (end - start + 1 > maxChunk) {
        return `bytes=${start}-${start + maxChunk - 1}`;
      }
      return `bytes=${start}-${end}`;
    }
  }
  return `bytes=${start}-${start + chunkSize - 1}`;
}

export const generateLessonVideoTicket = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { role: requesterRole, userId: requesterId, isPrimaryManager } = getRequesterInfo(req);
    const isStaff = requesterRole === 'TEACHER' || isPrimaryManager;
    const institutionId = getAuthorizedInstitutionId(req);

    const lesson = await (db as any).lesson.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        order: true,
        courseId: true,
        videoUrl: true,
        homeworkVideoUrl: true,
        pdfUrl: true,
        isPublished: true,
        scheduledPublishAt: true,
        prerequisiteAssessmentId: true,
        prerequisitePassingScore: true,
        deletedAt: true,
        course: { select: { institutionId: true, teacherId: true } }
      }
    });

    if (!lesson || lesson.deletedAt) {
      return res.status(404).json({ message: 'Lesson not found' });
    }
    if (lesson.course?.institutionId && (!institutionId || lesson.course.institutionId !== institutionId)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // Check enrollment
    const isEnrolled = await checkUserEnrollment(req.user, lesson.courseId);
    if (!isEnrolled) {
      return res.status(403).json({ message: 'Not enrolled in this course' });
    }

    // CRIT-03: Never issue a video ticket for hidden, scheduled, or prerequisite-locked lessons to non-staff
    if (!isStaff || (requesterRole === 'TEACHER' && lesson.course?.teacherId !== requesterId)) {
      const evalRes = await evaluateLessonAccessForStudent(lesson, requesterId);
      if (evalRes.accessState !== 'AVAILABLE') {
        return res.status(403).json({
          message: 'Lesson video is not currently available',
          code: evalRes.accessState === 'PREREQUISITE_LOCKED' ? 'PREREQUISITE_EXAM_REQUIRED' : `LESSON_${evalRes.accessState}`,
        });
      }
    }

    const userId = req.user?.userId || (req.user as any)?.id;
    const ticket = generateVideoTicket({
      userId,
      lessonId: id,
      role: req.user?.role,
      institutionId: (req.user as any)?.institutionId || (req as any).tenantContext?.institutionId,
      expiresInSeconds: 14400 // 4 hours viewing session
    });

    res.json({ ticket });
  } catch (error: any) {
    res.status(500).json({ message: 'Error generating video ticket' });
  }
};

export const streamLessonVideo = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    // Phase 1.8 (SEC-04): defense-in-depth — media endpoints REQUIRE a verified video-stream ticket
    // (set only by verifyToken's ticket branch) scoped to exactly this lesson. Ordinary API JWTs are rejected.
    if ((req.user as any)?.purpose !== 'video-stream') {
      return res.status(401).json({ message: 'A valid video stream ticket is required', code: 'VIDEO_TICKET_REQUIRED' });
    }
    if ((req.user as any).lessonId !== id) {
      return res.status(403).json({ message: 'Forbidden: Ticket is not valid for this lesson' });
    }

    const { role: requesterRole, userId: requesterId, isPrimaryManager } = getRequesterInfo(req);
    const isStaff = requesterRole === 'TEACHER' || isPrimaryManager;
    const institutionId = getAuthorizedInstitutionId(req);

    const lesson = await (db as any).lesson.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        order: true,
        courseId: true,
        videoUrl: true,
        homeworkVideoUrl: true,
        pdfUrl: true,
        isPublished: true,
        scheduledPublishAt: true,
        prerequisiteAssessmentId: true,
        prerequisitePassingScore: true,
        deletedAt: true,
        course: { select: { institutionId: true, teacherId: true } }
      }
    });

    if (!lesson || lesson.deletedAt) {
      return res.status(404).json({ message: 'Lesson not found' });
    }
    if (lesson.course?.institutionId && (!institutionId || lesson.course.institutionId !== institutionId)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // Check enrollment
    const isEnrolled = await checkUserEnrollment(req.user, lesson.courseId);
    if (!isEnrolled) {
      return res.status(403).json({ message: 'Not enrolled in this course' });
    }

    // CRIT-03: Enforce FR-04/FR-05/FR-07 live on stream endpoint (blocks tickets minted before unpublish)
    if (!isStaff || (requesterRole === 'TEACHER' && lesson.course?.teacherId !== requesterId)) {
      const evalRes = await evaluateLessonAccessForStudent(lesson, requesterId);
      if (evalRes.accessState !== 'AVAILABLE') {
        return res.status(403).json({
          message: 'Lesson video is not currently available',
          code: evalRes.accessState === 'PREREQUISITE_LOCKED' ? 'PREREQUISITE_EXAM_REQUIRED' : `LESSON_${evalRes.accessState}`,
        });
      }
    }

    const requestedVariant = String(req.query.variant || 'explanation').toLowerCase();
    const targetMediaUrl = requestedVariant === 'homework' ? lesson.homeworkVideoUrl : lesson.videoUrl;

    if (!targetMediaUrl) {
      return res.status(404).json({ message: 'No video attached to this lesson' });
    }

    // Phase 2.3: Strict HTTP Range header validation helper
    const parseByteRange = (
      rangeHeader: string,
      fileSize: number
    ): { start: number; end: number } | 'INVALID' => {
      if (!/^bytes=\d*-\d*$/i.test(rangeHeader.trim())) return 'INVALID';
      const raw = rangeHeader.trim().slice('bytes='.length);
      const [startStr, endStr] = raw.split('-');
      if (startStr === '' && endStr === '') return 'INVALID';

      let start: number;
      let end: number;
      if (startStr === '') {
        const suffixLen = Number(endStr);
        if (!Number.isInteger(suffixLen) || suffixLen <= 0) return 'INVALID';
        start = Math.max(0, fileSize - suffixLen);
        end = fileSize - 1;
      } else {
        start = Number(startStr);
        end = endStr === '' ? fileSize - 1 : Number(endStr);
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || start >= fileSize) {
          return 'INVALID';
        }
        if (end >= fileSize) end = fileSize - 1;
      }
      return { start, end };
    };

    // Phase 2.4: Unified strict provider classification (no arbitrary substring guessing)
    const classified = classifyVideoSource(targetMediaUrl);

    if (classified.provider === 'local' && classified.localRelPath) {
      // Phase 2.4.2 (HIGH-1): Enforce canonical containment, private-directory block (assessment-assets/),
      // symlink boundary (fs.realpathSync), and strict video-only extension allowlist.
      const uploadsRoot = path.resolve(process.cwd(), 'uploads');
      const privateDirs = PRIVATE_UPLOAD_SUBDIRECTORIES.map((d) => path.join(uploadsRoot, d));
      const segments = parseSafeUploadSegments(classified.localRelPath);
      if (!segments) {
        return res.status(400).json({ message: 'Invalid media path', error: 'INVALID_MEDIA_PATH' });
      }

      const resolvedFile = path.resolve(uploadsRoot, ...segments);
      if (resolvedFile === uploadsRoot || !isPathWithin(resolvedFile, uploadsRoot)) {
        return res.status(403).json({ message: 'Forbidden media path', error: 'FORBIDDEN_MEDIA_PATH' });
      }
      if (privateDirs.some((dir) => isPathWithin(resolvedFile, dir))) {
        return res.status(404).json({ message: 'Video file not found' });
      }

      const ext = path.extname(resolvedFile).toLowerCase();
      const allowedLocalVideoMimes: Record<string, string> = {
        '.mp4': 'video/mp4',
        '.webm': 'video/webm',
        '.ogg': 'video/ogg',
        '.mov': 'video/quicktime',
      };
      const contentType = allowedLocalVideoMimes[ext];
      if (!contentType) {
        return res.status(415).json({ message: 'Unsupported video media type', error: 'UNSUPPORTED_VIDEO_MEDIA_TYPE' });
      }

      if (!fs.existsSync(resolvedFile)) {
        return res.status(404).json({ message: 'Video file not found' });
      }

      let realRoot = uploadsRoot;
      let realFile: string;
      try {
        realRoot = fs.realpathSync(uploadsRoot);
        realFile = fs.realpathSync(resolvedFile);
      } catch {
        return res.status(404).json({ message: 'Video file not found' });
      }
      if (!isPathWithin(realFile, realRoot)) {
        return res.status(403).json({ message: 'Forbidden media path', error: 'SYMLINK_ESCAPE_BLOCKED' });
      }
      const realPrivateDirs = privateDirs.map((d) => {
        try {
          return fs.realpathSync(d);
        } catch {
          return d;
        }
      });
      if (realPrivateDirs.some((dir) => isPathWithin(realFile, dir))) {
        return res.status(404).json({ message: 'Video file not found' });
      }

      const stat = fs.statSync(realFile);
      if (!stat.isFile() || stat.size <= 0) {
        return res.status(404).json({ message: 'Video file not found' });
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");

      if (req.method === 'HEAD') {
        res.setHeader('Content-Length', String(stat.size));
        return res.status(200).end();
      }

      const rangeHeader = req.headers.range;
      if (rangeHeader) {
        const parsed = parseByteRange(rangeHeader, stat.size);
        if (parsed === 'INVALID') {
          res.setHeader('Content-Range', `bytes */${stat.size}`);
          return res.status(416).json({ message: 'Range Not Satisfiable' });
        }
        const chunkSize = parsed.end - parsed.start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${parsed.start}-${parsed.end}/${stat.size}`);
        res.setHeader('Content-Length', String(chunkSize));

        const fileStream = fs.createReadStream(realFile, { start: parsed.start, end: parsed.end });
        res.on('close', () => {
          if (!res.writableEnded) fileStream.destroy();
        });
        fileStream.on('error', () => {
          if (!res.headersSent) res.status(500).json({ message: 'Error streaming video file' });
          else res.end();
        });
        fileStream.pipe(res);
        return;
      }

      res.status(200);
      res.setHeader('Content-Length', String(stat.size));
      const fullStream = fs.createReadStream(realFile);
      res.on('close', () => {
        if (!res.writableEnded) fullStream.destroy();
      });
      fullStream.on('error', () => {
        if (!res.headersSent) res.status(500).json({ message: 'Error streaming video file' });
        else res.end();
      });
      fullStream.pipe(res);
      return;
    }

    // Phase 2.4 / 2.4.2: Official Server-Side Google Drive API v3 Streaming (fail-closed if unconfigured)
    if (classified.provider === 'google-drive' && classified.fileId) {
      if (!isGoogleDriveApiConfigured()) {
        return res.status(503).json({
          message: 'بث فيديوهات Google Drive غير مفعّل على الخادم حالياً (بيانات اعتماد Google Drive API غير مهيأة).',
          error: 'DRIVE_API_NOT_CONFIGURED',
        });
      }

      const abortController = new AbortController();
      // Phase 2.4.2 (LOW-3): Abort upstream only when client disconnects before response finishes
      res.on('close', () => {
        if (!res.writableEnded) abortController.abort();
      });

      const DRIVE_MAX_OPEN_ENDED_CHUNK_BYTES = 5 * 1024 * 1024; // 5 MB cap for open-ended Range: bytes=start-

      try {
        const meta = await fetchDriveFileMetadata(classified.fileId, abortController.signal);
        // Phase 2.4.2 (HIGH-3): Strictly validate metadata MIME type (never reflect untrusted types)
        const safeMetaMime = validateDriveVideoMimeType(meta.mimeType);
        if (!safeMetaMime) {
          return res.status(415).json({
            message: 'نوع ملف الفيديو غير مدعوم للبث داخل المنصة.',
            error: 'DRIVE_UNSUPPORTED_MEDIA_TYPE',
          });
        }

        res.setHeader('Content-Type', safeMetaMime);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");

        if (req.method === 'HEAD') {
          if (meta.size > 0) res.setHeader('Content-Length', String(meta.size));
          return res.status(200).end();
        }

        let validatedRange: string | undefined;
        if (req.headers.range) {
          const rawRange = req.headers.range.trim();
          if (meta.size > 0) {
            const parsed = parseByteRange(rawRange, meta.size);
            if (parsed === 'INVALID') {
              res.setHeader('Content-Range', `bytes */${meta.size}`);
              return res.status(416).json({ message: 'Range Not Satisfiable' });
            }
            // Phase 2.4.2 (MEDIUM-4): Cap open-ended range chunks (bytes=start-) to 5 MB
            const isOpenEnded = /^bytes=\d+-$/.test(rawRange.toLowerCase());
            const boundedEnd = isOpenEnded
              ? Math.min(parsed.end, parsed.start + DRIVE_MAX_OPEN_ENDED_CHUNK_BYTES - 1)
              : parsed.end;
            validatedRange = `bytes=${parsed.start}-${boundedEnd}`;
          } else {
            // Phase 2.4.2 (MEDIUM-4): Reject empty `bytes=-` when file size is unknown
            const m = rawRange.match(/^bytes=(\d*)-(\d*)$/i);
            if (!m || (!m[1] && !m[2])) {
              res.setHeader('Content-Range', 'bytes */*');
              return res.status(416).json({ message: 'Range Not Satisfiable' });
            }
            validatedRange = rawRange;
          }
        }

        const driveMedia = await openDriveMediaStream(classified.fileId, validatedRange, abortController.signal);
        const safeStreamMime = validateDriveVideoMimeType(driveMedia.contentType) || safeMetaMime;
        if (!safeStreamMime) {
          driveMedia.stream.destroy();
          return res.status(415).json({
            message: 'نوع ملف الفيديو غير مدعوم للبث داخل المنصة.',
            error: 'DRIVE_UNSUPPORTED_MEDIA_TYPE',
          });
        }

        res.status(driveMedia.status);
        res.setHeader('Content-Type', safeStreamMime);
        if (driveMedia.contentLength) res.setHeader('Content-Length', driveMedia.contentLength);
        if (driveMedia.contentRange) res.setHeader('Content-Range', driveMedia.contentRange);

        res.on('close', () => {
          if (!res.writableEnded) driveMedia.stream.destroy();
        });
        driveMedia.stream.on('error', () => {
          if (!res.headersSent) res.status(502).json({ message: 'تعذر إكمال بث الفيديو من Google Drive.', error: 'DRIVE_STREAM_ERROR' });
          else res.end();
        });
        driveMedia.stream.pipe(res);
        return;
      } catch (driveErr: any) {
        if (driveErr?.name === 'AbortError') {
          if (!res.headersSent) {
            return res.status(504).json({ message: 'انتهت مهلة الاتصال بخادم Google Drive.', error: 'DRIVE_UPSTREAM_TIMEOUT' });
          }
          return;
        }
        if (driveErr?.code === 'DRIVE_UNSUPPORTED_MEDIA_TYPE') {
          return res.status(415).json({ message: 'نوع ملف الفيديو غير مدعوم للبث داخل المنصة.', error: 'DRIVE_UNSUPPORTED_MEDIA_TYPE' });
        }
        if (driveErr?.code === 'DRIVE_FILE_NOT_FOUND') {
          return res.status(404).json({ message: 'ملف الفيديو غير موجود على Google Drive.', error: 'DRIVE_FILE_NOT_FOUND' });
        }
        if (driveErr?.code === 'DRIVE_PERMISSION_DENIED') {
          return res.status(502).json({ message: 'لا يملك خادم المنصة صلاحية قراءة هذا الملف على Google Drive.', error: 'DRIVE_PERMISSION_DENIED' });
        }
        if (driveErr?.code === 'RANGE_NOT_SATISFIABLE') {
          res.setHeader('Content-Range', driveErr?.contentRange || 'bytes */*');
          return res.status(416).json({ message: 'Range Not Satisfiable' });
        }
        return res.status(502).json({ message: 'تعذر بث الفيديو من Google Drive حالياً.', error: driveErr?.code || 'DRIVE_UPSTREAM_ERROR' });
      }
    }

    if (classified.provider === 'youtube') {
      return res.status(400).json({
        message: 'يتم تشغيل فيديوهات YouTube عبر مشغل YouTube الرسمي داخل صفحة الدرس.',
        error: 'YOUTUBE_REQUIRES_OFFICIAL_EMBED',
      });
    }

    if (classified.provider === 'invalid') {
      return res.status(400).json({ message: 'Invalid media path', error: classified.reason || 'INVALID_MEDIA_SOURCE' });
    }

    // Phase 2.3/2.4: Never redirect students off-platform to external websites
    return res.status(400).json({
      message: 'مصدر الفيديو غير مدعوم للبث الداخلي الآمن. يرجى رفع الفيديو على خادم المنصة أو استخدام مصدر معتمد.',
      error: 'UNSUPPORTED_IN_PLATFORM_MEDIA_SOURCE',
    });
  } catch (error: any) {
    console.error('streamLessonVideo Error:', error);
    if (!res.headersSent) {
      res.status(500).json({ message: 'Error streaming video' });
    }
  }
};

/**
 * Resolves an HLS master playlist key from a Lesson's videoUrl or associated VideoUpload.
 * Supported formats:
 * 1. Direct R2 key: videos/{uploadId}/attempts/{attemptNum}/hls/master.m3u8
 * 2. Upload ID (UUID): queries VideoUpload record for completed storagePath
 * 3. Prefix: upload:{id}
 */
export async function resolveLessonHlsMasterKey(
  target: { id?: string; videoUrl?: string | null; activeMediaId?: string | null } | string | null | undefined
): Promise<string | null> {
  if (!target) return null;

  if (typeof target === 'object' && target !== null) {
    const { videoUrl, activeMediaId } = target;
    // Enforce source consistency: if activeMediaId is set, verify its canonical source matches current videoUrl
    if (activeMediaId && videoUrl) {
      const driveFileId = extractDriveFileId(videoUrl);
      if (driveFileId) {
        const canonical = `gdrive:${driveFileId}`;
        try {
          const activeMedia = await (db as any).processedMedia.findUnique({
            where: { id: activeMediaId }
          });
          if (
            activeMedia &&
            activeMedia.status === 'COMPLETED' &&
            activeMedia.canonicalSource === canonical &&
            activeMedia.masterPlaylistKey
          ) {
            return activeMedia.masterPlaylistKey;
          }
        } catch (err: any) {
          logger.warn(`[HLS Gateway] Error resolving activeMedia ${activeMediaId}: ${err.message}`);
        }
      }
    }
    return resolveLessonHlsMasterKey(videoUrl);
  }

  const trimmed = target.trim();

  // 1. Direct master manifest S3 key (e.g. videos/upload-1/attempts/1/hls/master.m3u8 or videos/pm-1/attempts/token-1/hls/master.m3u8)
  const masterKeyMatch = trimmed.match(/(?:^|\/)(videos\/[a-zA-Z0-9_-]+\/attempts\/(?:token-\d+|\d+)\/hls\/master\.m3u8)(?:$|\?)/);
  if (masterKeyMatch && masterKeyMatch[1]) {
    return masterKeyMatch[1];
  }

  // 2. Direct VideoUpload UUID (36 chars)
  const uuidMatch = trimmed.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  if (uuidMatch) {
    try {
      const upload = await (db as any).videoUpload.findUnique({ where: { id: trimmed } });
      if (upload && upload.status === 'COMPLETED' && upload.storagePath) {
        if (upload.storagePath.includes('/hls/master.m3u8')) {
          return upload.storagePath;
        }
      }
    } catch (err: any) {
      const safeKey = trimmed.split('?')[0];
      logger.warn(`[HLS Gateway] Error resolving VideoUpload ${safeKey}: ${err.message}`);
    }
  }

  // 3. upload:{id} format
  if (trimmed.startsWith('upload:')) {
    const uploadId = trimmed.replace('upload:', '');
    try {
      const upload = await (db as any).videoUpload.findUnique({ where: { id: uploadId } });
      if (upload && upload.status === 'COMPLETED' && upload.storagePath) {
        if (upload.storagePath.includes('/hls/master.m3u8')) {
          return upload.storagePath;
        }
      }
    } catch (err: any) {
      const safeId = uploadId.split('?')[0];
      logger.warn(`[HLS Gateway] Error resolving VideoUpload ${safeId}: ${err.message}`);
    }
  }

  return null;
}

/**
 * Authenticated Private HLS Streaming Gateway
 * Streams master manifests, variant playlists, and .ts media chunks from private Cloudflare R2
 * after verifying student/teacher enrollment and enforcing strict path boundary security.
 */
export const streamLessonHls = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    // Phase 1.8 (SEC-04): defense-in-depth — media endpoints REQUIRE a verified video-stream ticket
    // (set only by verifyToken's ticket branch) scoped to exactly this lesson. Ordinary API JWTs are rejected.
    if ((req.user as any)?.purpose !== 'video-stream') {
      return res.status(401).json({ message: 'A valid video stream ticket is required', code: 'VIDEO_TICKET_REQUIRED' });
    }
    if ((req.user as any).lessonId !== id) {
      return res.status(403).json({ message: 'Forbidden: Ticket is not valid for this lesson' });
    }

    // Extract subpath after /lessons/:id/hls
    let subpath = (req.params as any)[0] || '';
    if (!subpath) {
      const hlsIndex = req.path.indexOf('/hls');
      if (hlsIndex !== -1) {
        subpath = req.path.substring(hlsIndex + 4).replace(/^\/+/, '');
      }
    }
    if (!subpath || subpath === '/') {
      subpath = 'master.m3u8';
    }

    // 1. Fetch lesson
    const { role: requesterRole, userId: requesterId, isPrimaryManager } = getRequesterInfo(req);
    const isStaff = requesterRole === 'TEACHER' || isPrimaryManager;
    const institutionId = getAuthorizedInstitutionId(req);

    const lesson = await (db as any).lesson.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        order: true,
        videoUrl: true,
        homeworkVideoUrl: true,
        pdfUrl: true,
        isPublished: true,
        scheduledPublishAt: true,
        prerequisiteAssessmentId: true,
        prerequisitePassingScore: true,
        deletedAt: true,
        activeMediaId: true,
        courseId: true,
        publishedAt: true,
        course: {
          select: {
            id: true,
            title: true,
            status: true,
            teacherId: true,
            institutionId: true
          }
        }
      }
    });

    if (!lesson || lesson.deletedAt) {
      return res.status(404).json({ message: 'Lesson not found' });
    }
    if (lesson.course?.institutionId && (!institutionId || lesson.course.institutionId !== institutionId)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // 2. Strict authorization check BEFORE checking storage or resolving HLS
    // (Prevents unauthorized users from determining whether an R2 object exists)
    const isEnrolled = await checkUserEnrollment(req.user, lesson.courseId);
    if (!isEnrolled) {
      return res.status(403).json({ message: 'Not enrolled in this course' });
    }

    // CRIT-03: Enforce FR-04/FR-05/FR-07 live on HLS parent and child resources
    if (!isStaff || (requesterRole === 'TEACHER' && lesson.course?.teacherId !== requesterId)) {
      const evalRes = await evaluateLessonAccessForStudent(lesson, requesterId);
      if (evalRes.accessState !== 'AVAILABLE') {
        return res.status(403).json({
          message: 'Lesson HLS stream is not currently available',
          code: evalRes.accessState === 'PREREQUISITE_LOCKED' ? 'PREREQUISITE_EXAM_REQUIRED' : `LESSON_${evalRes.accessState}`,
        });
      }
    }

    // 3. Resolve HLS master key from lesson (passing lesson object for source-consistency validation)
    const masterKey = await resolveLessonHlsMasterKey(lesson);
    if (!masterKey) {
      return res.status(404).json({ message: 'No HLS video stream available for this lesson' });
    }

    // 4. Derive attempt prefix boundary: videos/{uploadId}/attempts/{attemptNum}/hls/ or videos/{mediaId}/attempts/token-{token}/hls/
    const prefixMatch = masterKey.match(/^(videos\/[a-zA-Z0-9_-]+\/attempts\/(?:token-\d+|\d+)\/hls\/)master\.m3u8$/);
    if (!prefixMatch || !prefixMatch[1]) {
      const safeMaster = masterKey.split('?')[0];
      logger.error(`[HLS Gateway] Malformed master key for lesson ${id}: ${safeMaster}`);
      return res.status(500).json({ message: 'Invalid HLS package configuration' });
    }
    const attemptPrefix = prefixMatch[1];

    // 5. Path Security & Traversal Validation
    let decodedSubpath: string;
    try {
      decodedSubpath = decodeURIComponent(subpath);
    } catch {
      return res.status(400).json({ message: 'Invalid path encoding' });
    }

    // Normalize forward slashes and remove leading slashes
    const normalizedSubpath = path.posix.normalize(decodedSubpath.replace(/\\/g, '/')).replace(/^\/+/, '');

    // Strict rejection of path traversal
    if (
      normalizedSubpath.includes('..') ||
      normalizedSubpath.startsWith('../') ||
      normalizedSubpath.includes('/../') ||
      normalizedSubpath.endsWith('/..') ||
      path.posix.isAbsolute(decodedSubpath) ||
      decodedSubpath.startsWith('/') ||
      decodedSubpath.startsWith('\\')
    ) {
      return res.status(400).json({ message: 'Path traversal forbidden' });
    }

    // Extension verification: only serve .m3u8 manifests and .ts media chunks
    const isM3u8 = normalizedSubpath.endsWith('.m3u8');
    const isTs = normalizedSubpath.endsWith('.ts');
    if (!isM3u8 && !isTs) {
      return res.status(400).json({ message: 'Unsupported media format. Gateway only serves .m3u8 and .ts' });
    }

    // Full target R2 key
    const targetR2Key = `${attemptPrefix}${normalizedSubpath}`;

    // Boundary check: targetR2Key MUST strictly remain under attemptPrefix
    if (!targetR2Key.startsWith(attemptPrefix)) {
      return res.status(400).json({ message: 'Access outside HLS scope forbidden' });
    }

    // 6. Retrieve object stream from storage adapter
    const rangeHeader = isTs ? (req.headers.range as string | undefined) : undefined;
    const hlsResult = await getHlsObjectStream(targetR2Key, rangeHeader);

    if (!hlsResult) {
      return res.status(404).json({ message: 'HLS resource not found' });
    }

    // 7. Security and Cache Headers
    if (isM3u8) {
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

      // 8. Server-Side Playlist URL Rewriting
      // SECURITY HARDENING:
      // When the client authenticates using the Authorization header (the preferred security standard),
      // manifest lines are NEVER modified and NEVER have tokens appended to URLs.
      // If the client authenticated strictly via query parameter (?token=...) without an Authorization header,
      // preserve token propagation as a temporary backward-compatibility layer for native Safari / legacy players
      // that cannot attach headers to subresource fetches.
      const hasAuthHeader = Boolean(req.headers.authorization);
      const tokenQuery = !hasAuthHeader ? (req.query.token as string | undefined) : undefined;

      const chunks: Buffer[] = [];
      for await (const chunk of hlsResult.stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const manifestBuffer = Buffer.concat(chunks);
      let manifestText = manifestBuffer.toString('utf8');

      if (tokenQuery) {
        const encodedToken = encodeURIComponent(tokenQuery);
        manifestText = manifestText
          .split('\n')
          .map(line => {
            const trimmedLine = line.trim();
            if (
              trimmedLine &&
              !trimmedLine.startsWith('#') &&
              !trimmedLine.startsWith('http://') &&
              !trimmedLine.startsWith('https://') &&
              (trimmedLine.endsWith('.m3u8') || trimmedLine.endsWith('.ts'))
            ) {
              const separator = trimmedLine.includes('?') ? '&' : '?';
              return `${trimmedLine}${separator}token=${encodedToken}`;
            }
            return line;
          })
          .join('\n');
      }

      res.status(200);
      res.setHeader('Content-Length', Buffer.byteLength(manifestText, 'utf8'));
      return res.send(manifestText);
    }

    // 9. Media Segment (.ts) Streaming
    res.setHeader('Content-Type', 'video/mp2t');
    res.setHeader('Cache-Control', 'private, max-age=86400, immutable');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    if (hlsResult.contentLength !== undefined) {
      res.setHeader('Content-Length', hlsResult.contentLength);
    }
    if (hlsResult.contentRange) {
      res.setHeader('Content-Range', hlsResult.contentRange);
    }
    if (hlsResult.etag) {
      res.setHeader('ETag', hlsResult.etag);
    }

    res.status(hlsResult.statusCode || (rangeHeader ? 206 : 200));

    hlsResult.stream.on('error', (err: any) => {
      logger.error('[HLS Gateway] Upstream media stream error:', err.message);
      if (!res.headersSent) {
        res.status(502).json({ message: 'Stream error' });
      } else {
        res.end();
      }
    });

    if (typeof req.on === 'function') {
      req.on('close', () => {
        if (typeof (hlsResult.stream as any).destroy === 'function') {
          (hlsResult.stream as any).destroy();
        }
      });
    }

    if (typeof (hlsResult.stream as any).pipe === 'function') {
      hlsResult.stream.pipe(res);
    }
  } catch (error: any) {
    logger.error('[HLS Gateway] Internal error:', error.message);
    if (!res.headersSent) {
      res.status(500).json({ message: 'Internal streaming gateway error' });
    }
  }
};


