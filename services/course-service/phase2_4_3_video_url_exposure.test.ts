import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'events';

const mockCourseFindMany = vi.fn();
const mockCourseCount = vi.fn();
const mockCourseFindUnique = vi.fn();
const mockLessonFindMany = vi.fn();
const mockLessonCount = vi.fn();
const mockLessonFindUnique = vi.fn();
const mockUserFindUnique = vi.fn();
const mockAssessmentAttemptFindFirst = vi.fn();
const mockProcessedMediaFindUnique = vi.fn();
const mockCheckEnrollment = vi.fn();

vi.mock('../../packages/database/src/index.js', () => ({
  db: {
    course: {
      findMany: (...args: any[]) => mockCourseFindMany(...args),
      count: (...args: any[]) => mockCourseCount(...args),
      findUnique: (...args: any[]) => mockCourseFindUnique(...args),
    },
    lesson: {
      findMany: (...args: any[]) => mockLessonFindMany(...args),
      count: (...args: any[]) => mockLessonCount(...args),
      findUnique: (...args: any[]) => mockLessonFindUnique(...args),
    },
    user: {
      findUnique: (...args: any[]) => mockUserFindUnique(...args),
    },
    assessmentAttempt: {
      findFirst: (...args: any[]) => mockAssessmentAttemptFindFirst(...args),
    },
    processedMedia: {
      findUnique: (...args: any[]) => mockProcessedMediaFindUnique(...args),
    },
  },
}));

vi.mock('./src/utils/enrollment.js', () => ({
  checkUserEnrollment: (...args: any[]) => mockCheckEnrollment(...args),
}));

import {
  getCourses,
  getCourseDetails,
  getLessons,
  getLessonDetails,
  generateLessonVideoTicket,
  sanitizeLessonForStudentResponse,
} from './src/controllers/course.controller.js';
import {
  getCategorizedVideoLibrary,
  previewLessonVideo,
} from './src/controllers/brdEducation.controller.js';

const SECRET_DRIVE_FILE_ID = '1SecretDriveFileIdXYZ987654321';
const SECRET_DRIVE_URL = `https://drive.google.com/file/d/${SECRET_DRIVE_FILE_ID}/view?usp=sharing`;
const SECRET_HW_DRIVE_FILE_ID = '1SecretHomeworkDriveIdABC123456';
const SECRET_HW_DRIVE_URL = `https://drive.google.com/file/u/0/d/${SECRET_HW_DRIVE_FILE_ID}/view`;
const SECRET_LOCAL_VIDEO = '/uploads/videos/private-lecture-42.mp4';
const SECRET_LOCAL_HW = '/uploads/videos/private-homework-42.mp4';
const SECRET_HLS_KEY = 'videos/media-123/attempts/token-1/hls/master.m3u8';
const YOUTUBE_EXP_ID = 'dQw4w9WgXcQ';
const YOUTUBE_HW_ID = 'M7lc1UVf-VE';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

function makeReq(overrides: any = {}) {
  const req: any = new EventEmitter();
  req.method = overrides.method || 'GET';
  req.params = overrides.params || {};
  req.query = overrides.query || {};
  req.headers = overrides.headers || {};
  req.body = overrides.body || {};
  req.user = overrides.user || {
    userId: 'student-1',
    role: 'ONLINE_STUDENT',
    institutionId: 'inst-1',
  };
  req.tenantContext = overrides.tenantContext || { institutionId: 'inst-1' };
  return req;
}

function makeSyntheticLessons() {
  return [
    {
      id: 'lesson-drive-1',
      title: 'Private Drive Lecture',
      order: 1,
      courseId: 'course-1',
      videoUrl: SECRET_DRIVE_URL,
      homeworkVideoUrl: SECRET_HW_DRIVE_URL,
      pdfUrl: 'https://example.com/homework.pdf',
      isPublished: true,
      scheduledPublishAt: null,
      prerequisiteAssessmentId: null,
      prerequisitePassingScore: null,
      deletedAt: null,
      activeMediaId: 'media-123',
      activeMedia: {
        status: 'COMPLETED',
        canonicalSource: `gdrive:${SECRET_DRIVE_FILE_ID}`,
        masterPlaylistKey: SECRET_HLS_KEY,
      },
      course: { id: 'course-1', title: 'Math 101', institutionId: 'inst-1', teacherId: 'teacher-1' },
      quizzes: [{ id: 'q1', question: '2+2?', options: ['3', '4'], correctAnswer: '4' }],
      progress: [],
    },
    {
      id: 'lesson-local-2',
      title: 'Private Local Lecture',
      order: 2,
      courseId: 'course-1',
      videoUrl: SECRET_LOCAL_VIDEO,
      homeworkVideoUrl: SECRET_LOCAL_HW,
      pdfUrl: null,
      isPublished: true,
      scheduledPublishAt: null,
      prerequisiteAssessmentId: null,
      prerequisitePassingScore: null,
      deletedAt: null,
      activeMediaId: null,
      activeMedia: null,
      course: { id: 'course-1', title: 'Math 101', institutionId: 'inst-1', teacherId: 'teacher-1' },
      quizzes: [],
      progress: [],
    },
    {
      id: 'lesson-yt-3',
      title: 'Official YouTube Lecture',
      order: 3,
      courseId: 'course-1',
      videoUrl: `https://www.youtube.com/watch?v=${YOUTUBE_EXP_ID}`,
      homeworkVideoUrl: `https://youtu.be/${YOUTUBE_HW_ID}`,
      pdfUrl: null,
      isPublished: true,
      scheduledPublishAt: null,
      prerequisiteAssessmentId: null,
      prerequisitePassingScore: null,
      deletedAt: null,
      activeMediaId: null,
      activeMedia: null,
      course: { id: 'course-1', title: 'Math 101', institutionId: 'inst-1', teacherId: 'teacher-1' },
      quizzes: [],
      progress: [],
    },
  ];
}

function assertNoRawPrivateMediaLeak(payload: unknown) {
  const serialized = JSON.stringify(payload);
  expect(serialized).not.toContain('drive.google.com');
  expect(serialized).not.toContain('docs.google.com');
  expect(serialized).not.toContain(SECRET_DRIVE_FILE_ID);
  expect(serialized).not.toContain(SECRET_HW_DRIVE_FILE_ID);
  expect(serialized).not.toContain('gdrive:');
  expect(serialized).not.toContain('/uploads/videos/');
  expect(serialized).not.toContain('private-lecture-42.mp4');
  expect(serialized).not.toContain('private-homework-42.mp4');
  expect(serialized).not.toContain(SECRET_HLS_KEY);
  expect(serialized).not.toContain('"canonicalSource"');
  expect(serialized).not.toContain('"masterPlaylistKey"');
  expect(serialized).not.toContain('"activeMedia"');
}

describe('Phase 2.4.3 — Final Video URL Exposure Closure (MEDIUM-5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckEnrollment.mockResolvedValue(true);
    mockUserFindUnique.mockResolvedValue({
      id: 'student-1',
      country: 'EG',
      educationLevel: 'SECONDARY',
      gradeLevel: 'THIRD_GRADE',
    });
    mockProcessedMediaFindUnique.mockResolvedValue(null);
  });

  it('sanitizeLessonForStudentResponse strips videoUrl, homeworkVideoUrl, and activeMedia while preserving structured descriptors', () => {
    const [driveLesson, localLesson, ytLesson] = makeSyntheticLessons();

    const sDrive = sanitizeLessonForStudentResponse(driveLesson);
    assertNoRawPrivateMediaLeak(sDrive);
    expect(sDrive.videoUrl).toBeNull();
    expect(sDrive.homeworkVideoUrl).toBeNull();
    expect(sDrive.videoProvider).toBe('google-drive');
    expect(sDrive.hasVideo).toBe(true);
    expect(sDrive.youtubeVideoId).toBeNull();
    expect(sDrive.homeworkVideoProvider).toBe('google-drive');
    expect(sDrive.hasHomeworkVideo).toBe(true);
    expect(sDrive.homeworkYoutubeVideoId).toBeNull();
    expect(sDrive.activeMedia).toBeUndefined();

    const sLocal = sanitizeLessonForStudentResponse(localLesson);
    assertNoRawPrivateMediaLeak(sLocal);
    expect(sLocal.videoProvider).toBe('local');
    expect(sLocal.hasVideo).toBe(true);
    expect(sLocal.homeworkVideoProvider).toBe('local');
    expect(sLocal.hasHomeworkVideo).toBe(true);

    const sYt = sanitizeLessonForStudentResponse(ytLesson);
    expect(sYt.videoUrl).toBeNull();
    expect(sYt.homeworkVideoUrl).toBeNull();
    expect(sYt.videoProvider).toBe('youtube');
    expect(sYt.hasVideo).toBe(true);
    expect(sYt.youtubeVideoId).toBe(YOUTUBE_EXP_ID);
    expect(sYt.homeworkVideoProvider).toBe('youtube');
    expect(sYt.hasHomeworkVideo).toBe(true);
    expect(sYt.homeworkYoutubeVideoId).toBe(YOUTUBE_HW_ID);
  });

  it('MEDIUM-5 CLOSED on GET /api/courses (getCourses): student response never exposes Drive URLs, local paths, or activeMedia', async () => {
    const lessons = makeSyntheticLessons();
    mockCourseFindMany.mockResolvedValue([
      {
        id: 'course-1',
        title: 'Math 101',
        institutionId: 'inst-1',
        teacherId: 'teacher-1',
        lessons,
        _count: { enrollments: 10, lessons: 3, exams: 1, homeworks: 1 },
      },
    ]);
    mockCourseCount.mockResolvedValue(1);

    for (const role of ['ONLINE_STUDENT', 'CENTER_STUDENT', 'STUDENT']) {
      const res = makeRes();
      await getCourses(makeReq({ user: { userId: 'student-1', role, institutionId: 'inst-1' } }), res);
      expect(res.statusCode).toBe(200);
      assertNoRawPrivateMediaLeak(res.body);

      const returnedLessons = res.body.data[0].lessons;
      expect(returnedLessons).toHaveLength(3);
      expect(returnedLessons[0]).toMatchObject({
        id: 'lesson-drive-1',
        videoUrl: null,
        homeworkVideoUrl: null,
        videoProvider: 'google-drive',
        hasVideo: true,
        youtubeVideoId: null,
        homeworkVideoProvider: 'google-drive',
        hasHomeworkVideo: true,
        homeworkYoutubeVideoId: null,
      });
      expect(returnedLessons[1]).toMatchObject({
        id: 'lesson-local-2',
        videoUrl: null,
        homeworkVideoUrl: null,
        videoProvider: 'local',
        hasVideo: true,
        homeworkVideoProvider: 'local',
        hasHomeworkVideo: true,
      });
      expect(returnedLessons[2]).toMatchObject({
        id: 'lesson-yt-3',
        videoUrl: null,
        homeworkVideoUrl: null,
        videoProvider: 'youtube',
        hasVideo: true,
        youtubeVideoId: YOUTUBE_EXP_ID,
        homeworkVideoProvider: 'youtube',
        hasHomeworkVideo: true,
        homeworkYoutubeVideoId: YOUTUBE_HW_ID,
      });
    }
  });

  it('MEDIUM-5 CLOSED on GET /api/courses/:id (getCourseDetails): strips videoUrl, homeworkVideoUrl, and activeMedia while keeping hasActiveHls', async () => {
    const lessons = makeSyntheticLessons();
    mockCourseFindUnique.mockResolvedValue({
      id: 'course-1',
      title: 'Math 101',
      institutionId: 'inst-1',
      teacherId: 'teacher-1',
      status: 'PUBLISHED',
      lessons,
      _count: { lessons: 3, enrollments: 10, exams: 1, homeworks: 1 },
    });

    const res = makeRes();
    await getCourseDetails(makeReq({ params: { id: 'course-1' } }), res);
    expect(res.statusCode).toBe(200);
    assertNoRawPrivateMediaLeak(res.body);

    const driveLesson = res.body.lessons.find((l: any) => l.id === 'lesson-drive-1');
    expect(driveLesson.hasActiveHls).toBe(true);
    expect(driveLesson.videoProvider).toBe('google-drive');
    expect(driveLesson.hasVideo).toBe(true);
    expect(driveLesson.videoUrl).toBeNull();
    expect(driveLesson.homeworkVideoUrl).toBeNull();
    expect(driveLesson.activeMedia).toBeUndefined();
    expect(driveLesson.quizzes[0].correctAnswer).toBeUndefined();

    const ytLesson = res.body.lessons.find((l: any) => l.id === 'lesson-yt-3');
    expect(ytLesson.youtubeVideoId).toBe(YOUTUBE_EXP_ID);
    expect(ytLesson.homeworkYoutubeVideoId).toBe(YOUTUBE_HW_ID);
  });

  it('MEDIUM-5 CLOSED on GET /api/courses/lessons (getLessons) and GET /api/courses/lessons/:id (getLessonDetails)', async () => {
    const lessons = makeSyntheticLessons();
    mockLessonFindMany.mockResolvedValue(lessons);
    mockLessonCount.mockResolvedValue(3);

    const listRes = makeRes();
    await getLessons(makeReq(), listRes);
    expect(listRes.statusCode).toBe(200);
    assertNoRawPrivateMediaLeak(listRes.body);
    expect(listRes.body.data[2].youtubeVideoId).toBe(YOUTUBE_EXP_ID);
    expect(listRes.body.data[2].homeworkYoutubeVideoId).toBe(YOUTUBE_HW_ID);

    mockLessonFindUnique.mockResolvedValueOnce(lessons[0]);
    const detailRes = makeRes();
    await getLessonDetails(makeReq({ params: { id: 'lesson-drive-1' } }), detailRes);
    expect(detailRes.statusCode).toBe(200);
    assertNoRawPrivateMediaLeak(detailRes.body);
    expect(detailRes.body.videoProvider).toBe('google-drive');
    expect(detailRes.body.homeworkVideoProvider).toBe('google-drive');
    expect(detailRes.body.videoUrl).toBeNull();
    expect(detailRes.body.homeworkVideoUrl).toBeNull();

    // Scheduled lesson also has zero leaks
    const future = new Date(Date.now() + 3600_000).toISOString();
    mockLessonFindUnique.mockResolvedValueOnce({ ...lessons[0], scheduledPublishAt: future });
    const schedRes = makeRes();
    await getLessonDetails(makeReq({ params: { id: 'lesson-drive-1' } }), schedRes);
    expect(schedRes.statusCode).toBe(200);
    assertNoRawPrivateMediaLeak(schedRes.body);
    expect(schedRes.body.accessState).toBe('SCHEDULED');
    expect(schedRes.body.videoUrl).toBeNull();
    expect(schedRes.body.homeworkVideoUrl).toBeNull();
  });

  it('Authorized Teacher and Primary Manager retain raw videoUrl and homeworkVideoUrl for course management', async () => {
    const lessons = makeSyntheticLessons();
    mockCourseFindMany.mockResolvedValue([
      {
        id: 'course-1',
        title: 'Math 101',
        institutionId: 'inst-1',
        teacherId: 'teacher-1',
        lessons,
        _count: { enrollments: 10, lessons: 3, exams: 1, homeworks: 1 },
      },
    ]);
    mockCourseCount.mockResolvedValue(1);

    const teacherRes = makeRes();
    await getCourses(
      makeReq({ user: { userId: 'teacher-1', role: 'TEACHER', institutionId: 'inst-1' } }),
      teacherRes
    );
    expect(teacherRes.statusCode).toBe(200);
    expect(teacherRes.body.data[0].lessons[0].videoUrl).toBe(SECRET_DRIVE_URL);
    expect(teacherRes.body.data[0].lessons[0].homeworkVideoUrl).toBe(SECRET_HW_DRIVE_URL);

    const pmRes = makeRes();
    await getCourses(
      makeReq({
        user: { userId: 'admin-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
      }),
      pmRes
    );
    expect(pmRes.statusCode).toBe(200);
    expect(pmRes.body.data[0].lessons[0].videoUrl).toBe(SECRET_DRIVE_URL);
    expect(pmRes.body.data[0].lessons[1].videoUrl).toBe(SECRET_LOCAL_VIDEO);
  });

  it('Students cannot bypass sanitization through staff-only endpoints (video-library, preview) and non-enrolled/unauthorized roles fail closed', async () => {
    const prevSecret = process.env.VIDEO_TOKEN_SECRET;
    process.env.VIDEO_TOKEN_SECRET = 'phase243-ephemeral-test-video-ticket-secret';
    try {
      const studentReq = makeReq({
        params: { id: 'lesson-drive-1' },
        user: { userId: 'student-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1' },
      });

      const libRes = makeRes();
      await getCategorizedVideoLibrary(studentReq, libRes);
      expect(libRes.statusCode).toBe(403);

      const prevRes = makeRes();
      await previewLessonVideo(studentReq, prevRes);
      expect(prevRes.statusCode).toBe(403);

      // PARENT role denied on getCourses
      const parentRes = makeRes();
      await getCourses(
        makeReq({ user: { userId: 'parent-1', role: 'PARENT', institutionId: 'inst-1' } }),
        parentRes
      );
      expect(parentRes.statusCode).toBe(403);

      // Unenrolled student denied on generateLessonVideoTicket
      mockLessonFindUnique.mockResolvedValueOnce(makeSyntheticLessons()[0]);
      mockCheckEnrollment.mockResolvedValueOnce(false);
      const deniedTicketRes = makeRes();
      await generateLessonVideoTicket(studentReq, deniedTicketRes);
      expect(deniedTicketRes.statusCode).toBe(403);

      // Playback ticket authorization remains intact for enrolled students on AVAILABLE lessons
      mockLessonFindUnique.mockResolvedValueOnce(makeSyntheticLessons()[0]);
      const ticketRes = makeRes();
      await generateLessonVideoTicket(studentReq, ticketRes);
      expect(ticketRes.statusCode).toBe(200);
      expect(typeof ticketRes.body?.ticket).toBe('string');
      expect(ticketRes.body.ticket.length).toBeGreaterThan(20);
      assertNoRawPrivateMediaLeak(ticketRes.body);
    } finally {
      if (prevSecret === undefined) delete process.env.VIDEO_TOKEN_SECRET;
      else process.env.VIDEO_TOKEN_SECRET = prevSecret;
    }
  });
});
