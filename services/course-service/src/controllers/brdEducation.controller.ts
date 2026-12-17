import { Response } from 'express';
import { db } from '../../../../packages/database/src/index.js';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { logger } from '@shared/utils';

const STUDENT_ROLES = new Set(['ONLINE_STUDENT', 'CENTER_STUDENT', 'STUDENT']);
const VALID_CENTER_HOMEWORK_STATUSES = new Set(['COMPLETED', 'INCOMPLETE', 'MISSING']);
const MAX_BULK_ITEMS = 500;
const MAX_REORDER_ITEMS = 200;
const MAX_OFFLINE_SCORE = 9999.99;

/**
 * HIGH-02 / HIGH-10: Strict allowlist for content URLs (videoUrl, homeworkVideoUrl, pdfUrl, fileUrl).
 * Rejects javascript:, data:, vbscript:, file:, blob:, protocol-relative //, and control characters.
 */
export function isSafeContentUrl(raw: string | null | undefined): boolean {
  if (raw === null || raw === undefined) return true;
  const trimmed = String(raw).trim();
  if (!trimmed) return true;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  if (trimmed.startsWith('//')) return false;
  // Allow safe internal storage keys or API-relative paths
  if (/^(videos\/|\/uploads\/|\/api\/)/.test(trimmed)) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function parseStrictIsoDate(raw: unknown): Date | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const d = new Date(raw.trim());
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseStrictNumber(raw: unknown): number {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return Number.NaN;
  if (typeof raw === 'string' && raw.trim() === '') return Number.NaN;
  return Number(raw);
}

function getInstitutionId(req: AuthRequest): string | null {
  return (req as any).tenantContext?.institutionId || req.user?.institutionId || null;
}

function isCanonicalPM(req: AuthRequest): boolean {
  const role = String(req.user?.role || '').toUpperCase();
  return (role === 'ADMIN' || role === 'PRIMARY_MANAGER') && Boolean(req.user?.isPrimaryManager);
}

function isAuthorizedStaff(req: AuthRequest): boolean {
  const role = String(req.user?.role || '').toUpperCase();
  return role === 'TEACHER' || isCanonicalPM(req);
}

/**
 * Format a UTC Date into authoritative Cairo/Egypt local display string (FR-05).
 */
export function formatCairoDateTime(date: Date | null | undefined): string | null {
  if (!date) return null;
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

/**
 * FR-04, FR-05, FR-07: Authoritative server-side lecture visibility & link protection evaluator.
 * - Never trusts client clock; compares strictly against server `now`.
 * - Never exposes videoUrl, homeworkVideoUrl, or pdfUrl when HIDDEN, SCHEDULED, or PREREQUISITE_LOCKED.
 */
export async function evaluateLessonAccessForStudent(
  lesson: any,
  studentId: string,
  now: Date = new Date()
): Promise<{
  visible: boolean;
  accessState: 'AVAILABLE' | 'HIDDEN' | 'SCHEDULED' | 'PREREQUISITE_LOCKED';
  sanitizedLesson: any | null;
}> {
  // FR-04: Hidden / unlisted or soft-deleted lesson must NEVER appear or leak URLs to students
  if (lesson.deletedAt || lesson.isPublished === false) {
    return { visible: false, accessState: 'HIDDEN', sanitizedLesson: null };
  }

  // FR-05: Scheduled publishing — before scheduledPublishAt, show title/announcement ONLY; strip all protected URLs
  if (lesson.scheduledPublishAt) {
    const schedTime = new Date(lesson.scheduledPublishAt);
    if (!Number.isNaN(schedTime.getTime()) && schedTime.getTime() > now.getTime()) {
      return {
        visible: true,
        accessState: 'SCHEDULED',
        sanitizedLesson: {
          id: lesson.id,
          title: lesson.title,
          order: lesson.order ?? 0,
          courseId: lesson.courseId,
          isPublished: true,
          scheduledPublishAt: schedTime.toISOString(),
          cairoScheduledTime: formatCairoDateTime(schedTime),
          accessState: 'SCHEDULED',
          isLocked: true,
          videoUrl: null,
          homeworkVideoUrl: null,
          pdfUrl: null,
        },
      };
    }
  }

  // FR-07: Exam-gated progression — require passing score on configured prerequisiteAssessmentId
  if (lesson.prerequisiteAssessmentId) {
    let requiredScore: number | null =
      lesson.prerequisitePassingScore !== null && lesson.prerequisitePassingScore !== undefined
        ? Number(lesson.prerequisitePassingScore)
        : null;

    if (requiredScore === null || !Number.isFinite(requiredScore)) {
      const prereqAssessment = await (db as any).assessment?.findUnique?.({
        where: { id: lesson.prerequisiteAssessmentId },
        select: { passingScore: true },
      });
      if (prereqAssessment && typeof prereqAssessment.passingScore === 'number' && Number.isFinite(prereqAssessment.passingScore)) {
        requiredScore = prereqAssessment.passingScore;
      } else {
        // Fail closed when neither lesson nor assessment defines a valid passing threshold
        return {
          visible: true,
          accessState: 'PREREQUISITE_LOCKED',
          sanitizedLesson: {
            id: lesson.id,
            title: lesson.title,
            order: lesson.order ?? 0,
            courseId: lesson.courseId,
            isPublished: true,
            scheduledPublishAt: lesson.scheduledPublishAt || null,
            prerequisiteAssessmentId: lesson.prerequisiteAssessmentId,
            prerequisitePassingScore: null,
            accessState: 'PREREQUISITE_LOCKED',
            isLocked: true,
            videoUrl: null,
            homeworkVideoUrl: null,
            pdfUrl: null,
          },
        };
      }
    }

    const passingAttempt = await (db as any).assessmentAttempt.findFirst({
      where: {
        assessmentId: lesson.prerequisiteAssessmentId,
        studentId,
        status: { in: ['GRADED', 'SUBMITTED'] },
        cheatingDetected: false,
      },
      orderBy: { score: 'desc' },
      select: { id: true, score: true, status: true },
    });

    const threshold: number = requiredScore as number;
    const bestScore = passingAttempt && typeof passingAttempt.score === 'number' ? passingAttempt.score : -1;
    if (!passingAttempt || bestScore < threshold) {
      return {
        visible: true,
        accessState: 'PREREQUISITE_LOCKED',
        sanitizedLesson: {
          id: lesson.id,
          title: lesson.title,
          order: lesson.order ?? 0,
          courseId: lesson.courseId,
          isPublished: true,
          scheduledPublishAt: lesson.scheduledPublishAt || null,
          prerequisiteAssessmentId: lesson.prerequisiteAssessmentId,
          prerequisitePassingScore: threshold,
          accessState: 'PREREQUISITE_LOCKED',
          isLocked: true,
          videoUrl: null,
          homeworkVideoUrl: null,
          pdfUrl: null,
        },
      };
    }
  }

  // Available: return unified lecture entity (FR-02: explanation video + homework-solution video + homework PDF)
  return {
    visible: true,
    accessState: 'AVAILABLE',
    sanitizedLesson: {
      ...lesson,
      accessState: 'AVAILABLE',
      isLocked: false,
      cairoScheduledTime: formatCairoDateTime(lesson.scheduledPublishAt ? new Date(lesson.scheduledPublishAt) : null),
    },
  };
}

/**
 * FR-01: PUT /api/courses/reorder
 * Body: { items: [{ id: string, order: number }] }
 */
export const reorderCourses = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId || !isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden: Teacher or Primary Manager required' });
    }
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0 || items.length > MAX_REORDER_ITEMS) {
      return res.status(400).json({ message: `items array must contain between 1 and ${MAX_REORDER_ITEMS} entries` });
    }
    const normalized: Array<{ id: string; order: number }> = [];
    const seenIds = new Set<string>();
    for (const item of items) {
      const id = String(item?.id || '').trim();
      const orderNum = parseStrictNumber(item?.order);
      if (!id || !Number.isInteger(orderNum) || orderNum < 0 || seenIds.has(id)) {
        return res.status(400).json({ message: 'Each item must have a unique valid id and non-negative integer order' });
      }
      seenIds.add(id);
      normalized.push({ id, order: orderNum });
    }

    const ids = normalized.map((i) => i.id);
    const ownedCourses = await db.course.findMany({
      where: {
        id: { in: ids },
        institutionId,
        deletedAt: null,
        ...(isCanonicalPM(req) ? {} : { teacherId: req.user!.userId }),
      },
      select: { id: true },
    });
    if (ownedCourses.length !== new Set(ids).size) {
      return res.status(403).json({ message: 'Forbidden: One or more courses do not belong to your authorized scope' });
    }

    await db.$transaction(
      normalized.map((item) =>
        (db as any).course.update({
          where: { id: item.id },
          data: { order: item.order },
        })
      )
    );
    return res.json({ message: 'Courses reordered successfully', count: normalized.length });
  } catch (err: any) {
    logger.error('[reorderCourses] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to reorder courses' });
  }
};

/**
 * FR-01: PUT /api/courses/:courseId/lessons/reorder
 * Body: { items: [{ id: string, order: number }] }
 */
export const reorderLessons = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId || !isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden: Teacher or Primary Manager required' });
    }
    const { courseId } = req.params;
    const course = await db.course.findUnique({ where: { id: courseId }, select: { id: true, institutionId: true, teacherId: true, deletedAt: true } });
    if (!course || course.deletedAt || course.institutionId !== institutionId) {
      return res.status(404).json({ message: 'Course not found' });
    }
    if (!isCanonicalPM(req) && course.teacherId !== req.user!.userId) {
      return res.status(403).json({ message: 'Forbidden: You do not own this course' });
    }

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0 || items.length > MAX_REORDER_ITEMS) {
      return res.status(400).json({ message: `items array must contain between 1 and ${MAX_REORDER_ITEMS} entries` });
    }
    const normalized: Array<{ id: string; order: number }> = [];
    const seenIds = new Set<string>();
    for (const item of items) {
      const id = String(item?.id || '').trim();
      const orderNum = parseStrictNumber(item?.order);
      if (!id || !Number.isInteger(orderNum) || orderNum < 0 || seenIds.has(id)) {
        return res.status(400).json({ message: 'Each item must have a unique valid id and non-negative integer order' });
      }
      seenIds.add(id);
      normalized.push({ id, order: orderNum });
    }

    const ids = normalized.map((i) => i.id);
    const courseLessons = await db.lesson.findMany({
      where: { id: { in: ids }, courseId, deletedAt: null },
      select: { id: true },
    });
    if (courseLessons.length !== new Set(ids).size) {
      return res.status(403).json({ message: 'Forbidden: One or more lessons do not belong to this course' });
    }

    await db.$transaction(
      normalized.map((item) =>
        (db as any).lesson.update({
          where: { id: item.id },
          data: { order: item.order },
        })
      )
    );
    return res.json({ message: 'Lessons reordered successfully', count: normalized.length });
  } catch (err: any) {
    logger.error('[reorderLessons] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to reorder lessons' });
  }
};

/**
 * FR-03: GET /api/courses/video-library
 * Categorized administrative video links library grouped by course (ordered by numeric order).
 */
export const getCategorizedVideoLibrary = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId || !isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden: Teacher or Primary Manager required' });
    }
    const courseIdFilter = req.query.courseId ? String(req.query.courseId) : undefined;
    const courses = await (db as any).course.findMany({
      where: {
        institutionId,
        deletedAt: null,
        ...(courseIdFilter ? { id: courseIdFilter } : {}),
        ...(isCanonicalPM(req) ? {} : { teacherId: req.user!.userId }),
      },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        title: true,
        order: true,
        status: true,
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
          },
        },
      },
    });
    return res.json({
      serverTimeUtc: new Date().toISOString(),
      timezone: 'Africa/Cairo',
      courses: courses.map((c: any) => ({
        ...c,
        lessons: c.lessons.map((l: any) => ({
          ...l,
          cairoScheduledTime: formatCairoDateTime(l.scheduledPublishAt ? new Date(l.scheduledPublishAt) : null),
        })),
      })),
    });
  } catch (err: any) {
    logger.error('[getCategorizedVideoLibrary] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to load video library' });
  }
};

/**
 * FR-04: PATCH /api/courses/lessons/:id/publish-toggle
 * Immediately toggles lesson visibility (isPublished) without deleting/recreating links.
 */
export const toggleLessonPublish = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId || !isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden: Teacher or Primary Manager required' });
    }
    const lesson = await (db as any).lesson.findUnique({
      where: { id: req.params.id },
      include: { course: { select: { id: true, institutionId: true, teacherId: true } } },
    });
    if (!lesson || lesson.deletedAt || lesson.course?.institutionId !== institutionId) {
      return res.status(404).json({ message: 'Lesson not found' });
    }
    if (!isCanonicalPM(req) && lesson.course?.teacherId !== req.user!.userId) {
      return res.status(403).json({ message: 'Forbidden: You do not own this course' });
    }

    const nextPublished = typeof req.body?.isPublished === 'boolean' ? req.body.isPublished : !lesson.isPublished;
    const updated = await (db as any).lesson.update({
      where: { id: lesson.id },
      data: {
        isPublished: nextPublished,
        ...(nextPublished && !lesson.publishedAt ? { publishedAt: new Date() } : {}),
      },
    });
    return res.json({ id: updated.id, isPublished: updated.isPublished, publishedAt: updated.publishedAt });
  } catch (err: any) {
    logger.error('[toggleLessonPublish] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to toggle lesson visibility' });
  }
};

/**
 * FR-06: GET /api/courses/lessons/:id/preview
 * Narrowly scoped, auditable Admin/Teacher preview bypassing enrollment, schedule, and prerequisite exam ONLY for authorized staff.
 */
export const previewLessonVideo = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId || !isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden: Preview is restricted to authorized Teacher or Primary Manager' });
    }
    const lesson = await (db as any).lesson.findUnique({
      where: { id: req.params.id },
      include: { course: { select: { id: true, title: true, institutionId: true, teacherId: true } } },
    });
    if (!lesson || lesson.deletedAt || lesson.course?.institutionId !== institutionId) {
      return res.status(404).json({ message: 'Lesson not found' });
    }
    if (!isCanonicalPM(req) && lesson.course?.teacherId !== req.user!.userId) {
      return res.status(403).json({ message: 'Forbidden: You do not own this course' });
    }

    logger.info('[FR-06 PREVIEW] Authorized staff lesson preview', {
      actorUserId: req.user!.userId,
      actorRole: req.user!.role,
      institutionId,
      lessonId: lesson.id,
      isPublished: lesson.isPublished,
    });

    return res.json({
      previewMode: true,
      id: lesson.id,
      title: lesson.title,
      order: lesson.order,
      courseId: lesson.courseId,
      courseTitle: lesson.course?.title,
      isPublished: lesson.isPublished,
      scheduledPublishAt: lesson.scheduledPublishAt,
      cairoScheduledTime: formatCairoDateTime(lesson.scheduledPublishAt ? new Date(lesson.scheduledPublishAt) : null),
      videoUrl: lesson.videoUrl,
      homeworkVideoUrl: lesson.homeworkVideoUrl,
      pdfUrl: lesson.pdfUrl,
      prerequisiteAssessmentId: lesson.prerequisiteAssessmentId,
      prerequisitePassingScore: lesson.prerequisitePassingScore ? Number(lesson.prerequisitePassingScore) : null,
    });
  } catch (err: any) {
    logger.error('[previewLessonVideo] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to preview lesson' });
  }
};

/**
 * FR-08: POST /api/courses/center-homework (single or bulk)
 * Status strictly in: COMPLETED | INCOMPLETE | MISSING
 */
export const recordCenterHomework = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId || !isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden: Teacher or Primary Manager required' });
    }
    const entries = Array.isArray(req.body?.records) ? req.body.records : [req.body];
    if (entries.length === 0 || entries.length > MAX_BULK_ITEMS) {
      return res.status(400).json({ message: `Homework records must contain between 1 and ${MAX_BULK_ITEMS} entries` });
    }

    const allowOverwrite = req.body?.allowOverwrite !== false;
    const validated: Array<{ studentId: string; lessonId: string; status: string; notes: string | null; existingNotes: string | null }> = [];
    const errors: any[] = [];

    for (const entry of entries) {
      const studentId = String(entry?.studentId || '').trim();
      const lessonId = String(entry?.lessonId || '').trim();
      const status = String(entry?.status || '').trim().toUpperCase();
      if (!studentId || !lessonId || !VALID_CENTER_HOMEWORK_STATUSES.has(status)) {
        errors.push({ studentId, lessonId, error: 'Invalid studentId, lessonId, or status (must be COMPLETED, INCOMPLETE, or MISSING)' });
        continue;
      }

      const [student, lesson] = await Promise.all([
        db.user.findFirst({ where: { id: studentId, institutionId, deletedAt: null }, select: { id: true, role: true } }),
        db.lesson.findFirst({ where: { id: lessonId, deletedAt: null, course: { institutionId } }, select: { id: true, course: { select: { teacherId: true } } } }),
      ]);
      if (!student || !STUDENT_ROLES.has(String(student.role).toUpperCase())) {
        errors.push({ studentId, lessonId, error: 'Student not found in authorized institution' });
        continue;
      }
      if (!lesson || (!isCanonicalPM(req) && lesson.course?.teacherId !== req.user!.userId)) {
        errors.push({ studentId, lessonId, error: 'Lesson not found in authorized scope' });
        continue;
      }

      const existing = await (db as any).centerHomeworkRecord.findUnique({
        where: { studentId_lessonId: { studentId, lessonId } },
      });
      if (existing && !allowOverwrite) {
        errors.push({ studentId, lessonId, error: 'Record already exists; pass allowOverwrite=true to update' });
        continue;
      }

      validated.push({
        studentId,
        lessonId,
        status,
        notes: entry?.notes !== undefined ? (entry.notes === null ? null : String(entry.notes)) : null,
        existingNotes: existing?.notes ?? null,
      });
    }

    if (errors.length > 0) {
      return res.status(400).json({ message: 'Center homework batch rejected due to validation errors', savedCount: 0, errorCount: errors.length, errors });
    }

    const saved = await db.$transaction(
      validated.map((v) =>
        (db as any).centerHomeworkRecord.upsert({
          where: { studentId_lessonId: { studentId: v.studentId, lessonId: v.lessonId } },
          update: { status: v.status, notes: v.notes ?? v.existingNotes ?? null, recordedById: req.user!.userId },
          create: { institutionId, studentId: v.studentId, lessonId: v.lessonId, status: v.status, notes: v.notes ?? null, recordedById: req.user!.userId },
        })
      )
    );
    return res.status(200).json({ savedCount: saved.length, errorCount: 0, records: saved, errors: [] });
  } catch (err: any) {
    logger.error('[recordCenterHomework] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to record center homework' });
  }
};

/**
 * FR-08: GET /api/courses/center-homework
 */
export const listCenterHomework = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId) return res.status(403).json({ message: 'Forbidden: Missing institution context' });

    const role = String(req.user?.role || '').toUpperCase();
    const { studentId, lessonId, search } = req.query;
    const where: any = { institutionId };

    if (STUDENT_ROLES.has(role)) {
      where.studentId = req.user!.userId;
    } else if (role === 'PARENT') {
      const children = await db.user.findMany({ where: { parentId: req.user!.userId, institutionId, deletedAt: null }, select: { id: true } });
      const childIds = children.map((c) => c.id);
      if (studentId && !childIds.includes(String(studentId))) {
        return res.status(403).json({ message: 'Forbidden: Student is not linked to this parent' });
      }
      where.studentId = studentId ? String(studentId) : { in: childIds };
    } else if (!isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden' });
    } else {
      if (studentId) where.studentId = String(studentId);
      if (!isCanonicalPM(req)) {
        where.lesson = { course: { teacherId: req.user!.userId } };
      }
    }

    if (lessonId) where.lessonId = String(lessonId);
    if (search && isAuthorizedStaff(req)) {
      const q = String(search).trim();
      where.student = { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] };
    }

    const records = await (db as any).centerHomeworkRecord.findMany({
      where,
      include: {
        student: { select: { id: true, name: true, email: true, role: true } },
        lesson: { select: { id: true, title: true, order: true, courseId: true } },
      },
      orderBy: { recordedAt: 'desc' },
    });
    return res.json({ data: records, total: records.length });
  } catch (err: any) {
    logger.error('[listCenterHomework] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to fetch center homework records' });
  }
};

/**
 * FR-09: POST /api/courses/offline-exams
 */
export const createOfflineExam = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId || !isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden: Teacher or Primary Manager required' });
    }
    const name = String(req.body?.name || '').trim();
    const examDate = parseStrictIsoDate(req.body?.examDate);
    const maxScoreNum = parseStrictNumber(req.body?.maxScore);
    if (!name || !examDate || !Number.isFinite(maxScoreNum) || maxScoreNum <= 0 || maxScoreNum > MAX_OFFLINE_SCORE) {
      return res.status(400).json({ message: `Valid name, examDate, and maxScore (0 < maxScore <= ${MAX_OFFLINE_SCORE}) are required` });
    }
    const scaled = maxScoreNum * 100;
    if (Math.abs(scaled - Math.round(scaled)) > 1e-6) {
      return res.status(400).json({ message: 'maxScore must have at most 2 decimal places' });
    }

    // MED-03: In single-teacher scope, if Primary Manager creates an offline exam, assign to institution's teacher so Teacher can manage/grade it
    let assignedTeacherId = req.user!.userId;
    if (isCanonicalPM(req)) {
      const institutionTeacher = await db.user.findFirst({
        where: { institutionId, role: 'TEACHER', deletedAt: null },
        select: { id: true },
      });
      if (institutionTeacher?.id) {
        assignedTeacherId = institutionTeacher.id;
      }
    }

    const exam = await (db as any).offlineCenterExam.create({
      data: {
        institutionId,
        teacherId: assignedTeacherId,
        name,
        examDate,
        maxScore: (Math.round(scaled) / 100).toFixed(2),
        createdById: req.user!.userId,
      },
    });
    return res.status(201).json(exam);
  } catch (err: any) {
    logger.error('[createOfflineExam] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to create offline exam' });
  }
};

/**
 * FR-09: GET /api/courses/offline-exams
 */
export const listOfflineExams = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId || !isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden: Teacher or Primary Manager required' });
    }
    // Single-teacher scope: Teacher and Primary Manager both see the institution's offline exams
    const exams = await (db as any).offlineCenterExam.findMany({
      where: { institutionId },
      include: {
        grades: {
          include: { student: { select: { id: true, name: true, email: true } } },
        },
      },
      orderBy: { examDate: 'desc' },
    });
    return res.json({ data: exams, total: exams.length });
  } catch (err: any) {
    logger.error('[listOfflineExams] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to list offline exams' });
  }
};

/**
 * FR-09: PUT /api/courses/offline-exams/:examId
 */
export const updateOfflineExam = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId || !isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden: Teacher or Primary Manager required' });
    }
    const existing = await (db as any).offlineCenterExam.findFirst({
      where: { id: req.params.examId, institutionId },
    });
    if (!existing) return res.status(404).json({ message: 'Offline exam not found' });

    const data: any = {};
    if (req.body?.name !== undefined) {
      const name = String(req.body.name).trim();
      if (!name) return res.status(400).json({ message: 'Valid name is required' });
      data.name = name;
    }
    if (req.body?.examDate !== undefined) {
      const d = parseStrictIsoDate(req.body.examDate);
      if (!d) return res.status(400).json({ message: 'Valid ISO examDate is required' });
      data.examDate = d;
    }
    if (req.body?.maxScore !== undefined) {
      const maxScoreNum = parseStrictNumber(req.body.maxScore);
      const scaled = maxScoreNum * 100;
      if (
        !Number.isFinite(maxScoreNum) ||
        maxScoreNum <= 0 ||
        maxScoreNum > MAX_OFFLINE_SCORE ||
        Math.abs(scaled - Math.round(scaled)) > 1e-6
      ) {
        return res.status(400).json({ message: `Positive maxScore (<= ${MAX_OFFLINE_SCORE}, max 2 decimal places) is required` });
      }
      // HIGH-03: Never allow reducing maxScore below any already recorded student grade
      const highestGrade = await (db as any).offlineCenterExamGrade.findFirst({
        where: { examId: existing.id, institutionId },
        orderBy: { obtainedScore: 'desc' },
        select: { obtainedScore: true },
      });
      if (highestGrade && Number(highestGrade.obtainedScore) > maxScoreNum) {
        return res.status(400).json({
          message: `Cannot reduce maxScore below existing recorded student grade (${Number(highestGrade.obtainedScore)})`,
          code: 'MAX_SCORE_BELOW_EXISTING_GRADE',
        });
      }
      data.maxScore = (Math.round(scaled) / 100).toFixed(2);
    }

    const updated = await (db as any).offlineCenterExam.update({ where: { id: existing.id }, data });
    return res.json(updated);
  } catch (err: any) {
    logger.error('[updateOfflineExam] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to update offline exam' });
  }
};

/**
 * FR-09: POST /api/courses/offline-exams/:examId/grades (single or bulk)
 * Validates 0 <= obtainedScore <= maxScore using exact hundredths (Decimal(6,2)).
 */
export const recordOfflineExamGrades = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId || !isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden: Teacher or Primary Manager required' });
    }
    const exam = await (db as any).offlineCenterExam.findFirst({
      where: { id: req.params.examId, institutionId },
    });
    if (!exam) return res.status(404).json({ message: 'Offline exam not found' });

    const maxScoreHundredths = Math.round(Number(exam.maxScore) * 100);
    const entries = Array.isArray(req.body?.grades) ? req.body.grades : [req.body];
    if (entries.length === 0 || entries.length > MAX_BULK_ITEMS) {
      return res.status(400).json({ message: `Grade entries must contain between 1 and ${MAX_BULK_ITEMS} records` });
    }

    const allowOverwrite = req.body?.allowOverwrite !== false;
    const validated: Array<{ studentId: string; formattedScore: string; notes: string | null; existingNotes: string | null }> = [];
    const errors: any[] = [];

    for (const entry of entries) {
      const studentId = String(entry?.studentId || '').trim();
      const scoreNum = parseStrictNumber(entry?.obtainedScore);
      const scaled = scoreNum * 100;
      const hundredths = Math.round(scaled);
      if (
        !studentId ||
        !Number.isFinite(scoreNum) ||
        Math.abs(scaled - hundredths) > 1e-6 ||
        hundredths < 0 ||
        hundredths > maxScoreHundredths
      ) {
        errors.push({ studentId, error: `obtainedScore must be between 0 and ${Number(exam.maxScore)} (max 2 decimal places)` });
        continue;
      }

      const student = await db.user.findFirst({ where: { id: studentId, institutionId, deletedAt: null }, select: { id: true, role: true } });
      if (!student || !STUDENT_ROLES.has(String(student.role).toUpperCase())) {
        errors.push({ studentId, error: 'Student not found in authorized institution' });
        continue;
      }

      const existing = await (db as any).offlineCenterExamGrade.findUnique({
        where: { examId_studentId: { examId: exam.id, studentId } },
      });
      if (existing && !allowOverwrite) {
        errors.push({ studentId, error: 'Grade already exists; pass allowOverwrite=true to update' });
        continue;
      }

      validated.push({
        studentId,
        formattedScore: (hundredths / 100).toFixed(2),
        notes: entry?.notes !== undefined ? (entry.notes === null ? null : String(entry.notes)) : null,
        existingNotes: existing?.notes ?? null,
      });
    }

    if (errors.length > 0) {
      return res.status(400).json({ message: 'Offline exam grades batch rejected due to validation errors', savedCount: 0, errorCount: errors.length, errors });
    }

    const saved = await db.$transaction(
      validated.map((v) =>
        (db as any).offlineCenterExamGrade.upsert({
          where: { examId_studentId: { examId: exam.id, studentId: v.studentId } },
          update: { obtainedScore: v.formattedScore, notes: v.notes ?? v.existingNotes ?? null, recordedById: req.user!.userId },
          create: { institutionId, examId: exam.id, studentId: v.studentId, obtainedScore: v.formattedScore, notes: v.notes ?? null, recordedById: req.user!.userId },
        })
      )
    );
    return res.status(200).json({ savedCount: saved.length, errorCount: 0, grades: saved, errors: [] });
  } catch (err: any) {
    logger.error('[recordOfflineExamGrades] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to record offline exam grades' });
  }
};

/**
 * FR-08 & FR-09: GET /api/courses/offline-exams/student/:studentId
 * Returns offline exam grades AND center homework records for a student profile/report.
 */
export const getStudentOfflineRecords = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = getInstitutionId(req);
    if (!institutionId) return res.status(403).json({ message: 'Forbidden: Missing institution context' });

    const targetStudentId = req.params.studentId;
    const role = String(req.user?.role || '').toUpperCase();

    if (STUDENT_ROLES.has(role) && targetStudentId !== req.user!.userId) {
      return res.status(403).json({ message: 'Forbidden: Cannot view another student records' });
    }
    if (role === 'PARENT') {
      const child = await db.user.findFirst({ where: { id: targetStudentId, parentId: req.user!.userId, institutionId, deletedAt: null }, select: { id: true } });
      if (!child) return res.status(403).json({ message: 'Forbidden: Student is not linked to this parent' });
    } else if (!STUDENT_ROLES.has(role) && !isAuthorizedStaff(req)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    const homeworkWhere: any = { institutionId, studentId: targetStudentId };
    if (role === 'TEACHER' && !isCanonicalPM(req)) {
      homeworkWhere.lesson = { course: { teacherId: req.user!.userId } };
    }

    const [examGrades, homeworkRecords] = await Promise.all([
      (db as any).offlineCenterExamGrade.findMany({
        where: { institutionId, studentId: targetStudentId },
        include: { exam: { select: { id: true, name: true, examDate: true, maxScore: true } } },
        orderBy: { recordedAt: 'desc' },
      }),
      (db as any).centerHomeworkRecord.findMany({
        where: homeworkWhere,
        include: { lesson: { select: { id: true, title: true, order: true, courseId: true } } },
        orderBy: { recordedAt: 'desc' },
      }),
    ]);

    return res.json({ studentId: targetStudentId, examGrades, homeworkRecords });
  } catch (err: any) {
    logger.error('[getStudentOfflineRecords] error', { error: err?.message });
    return res.status(500).json({ message: 'Failed to fetch student offline records' });
  }
};
