import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import { Readable, Writable } from 'stream';

const mockLessonFindUnique = vi.fn();
const mockCheckEnrollment = vi.fn();
const mockAssessmentAttemptFindFirst = vi.fn();
const mockVideoProgressUpsert = vi.fn();
const mockIsDriveConfigured = vi.fn();
const mockFetchDriveMeta = vi.fn();
const mockOpenDriveStream = vi.fn();

vi.mock('../../packages/database/src/index.js', () => ({
  db: {
    lesson: { findUnique: (...args: any[]) => mockLessonFindUnique(...args) },
    assessmentAttempt: { findFirst: (...args: any[]) => mockAssessmentAttemptFindFirst(...args) },
    videoProgress: {
      upsert: (...args: any[]) => mockVideoProgressUpsert(...args),
      findUnique: vi.fn(),
    },
    lessonQuiz: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));

vi.mock('./src/utils/enrollment.js', () => ({
  checkUserEnrollment: (...args: any[]) => mockCheckEnrollment(...args),
}));

vi.mock('./src/services/googleDriveStream.service.js', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    isGoogleDriveApiConfigured: () => mockIsDriveConfigured(),
    fetchDriveFileMetadata: (...args: any[]) => mockFetchDriveMeta(...args),
    openDriveMediaStream: (...args: any[]) => mockOpenDriveStream(...args),
  };
});

import { classifyVideoSource } from './src/services/videoProvider.service.js';
import { validateDriveVideoMimeType } from './src/services/googleDriveStream.service.js';
import {
  streamLessonVideo,
  getLessonDetails,
  updateVideoProgress,
} from './src/controllers/course.controller.js';

function makeStreamRes() {
  const chunks: Buffer[] = [];
  const headers: Record<string, string> = {};
  const stream: any = new Writable({
    write(chunk, _enc, cb) {
      chunks.push(Buffer.from(chunk));
      cb();
    },
  });
  stream.statusCode = 200;
  stream.body = null;
  stream.headers = headers;
  stream.headersSent = false;
  stream.setHeader = (k: string, v: string) => {
    headers[k.toLowerCase()] = v;
  };
  stream.status = (code: number) => {
    stream.statusCode = code;
    return stream;
  };
  stream.json = (payload: any) => {
    stream.body = payload;
    stream.headersSent = true;
    return stream;
  };
  const origEnd = stream.end.bind(stream);
  stream.end = (...args: any[]) => {
    stream.headersSent = true;
    return origEnd(...args);
  };
  stream.getBuffer = () => Buffer.concat(chunks);
  return stream;
}

function makeReq(overrides: any = {}) {
  const req: any = new EventEmitter();
  req.method = overrides.method || 'GET';
  req.params = overrides.params || { id: 'lesson-sec-1' };
  req.query = overrides.query || {};
  req.headers = overrides.headers || {};
  req.body = overrides.body || {};
  req.user = overrides.user || {
    userId: 'student-1',
    role: 'ONLINE_STUDENT',
    purpose: 'video-stream',
    lessonId: 'lesson-sec-1',
    institutionId: 'inst-1',
  };
  req.tenantContext = { institutionId: 'inst-1' };
  return req;
}

describe('Phase 2.4.2 — Adversarial Security & Remediation Verification', () => {
  const uploadsRoot = path.resolve(process.cwd(), 'uploads');
  const assessmentDir = path.join(uploadsRoot, 'assessment-assets');
  const testVideosDir = path.join(uploadsRoot, 'videos');
  const secretAssetPath = path.join(assessmentDir, 'p242-secret-exam.png');
  const maliciousHtmlPath = path.join(testVideosDir, 'p242-evil.html');

  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckEnrollment.mockResolvedValue(true);
    mockIsDriveConfigured.mockReturnValue(true);
    fs.mkdirSync(assessmentDir, { recursive: true });
    fs.mkdirSync(testVideosDir, { recursive: true });
    fs.writeFileSync(secretAssetPath, Buffer.from('SECRET-EXAM-PNG'));
    fs.writeFileSync(maliciousHtmlPath, Buffer.from('<script>alert(1)</script>'));
  });

  afterEach(() => {
    for (const p of [secretAssetPath, maliciousHtmlPath]) {
      try {
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {
        // Ignore cleanup errors
      }
    }
  });

  it('LOW-1: rejects embedded credentials, explicit ports, cleartext http, backslashes, and accepts /file/u/0/d/ Drive URLs', () => {
    expect(classifyVideoSource('https://user:pass@drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBd/view')).toEqual({
      provider: 'invalid',
      reason: 'EMBEDDED_CREDENTIALS_NOT_ALLOWED',
    });
    expect(classifyVideoSource('https://www.youtube.com:8443/watch?v=dQw4w9WgXcQ')).toEqual({
      provider: 'invalid',
      reason: 'UNSUPPORTED_PORT',
    });
    expect(classifyVideoSource('http://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
      provider: 'invalid',
      reason: 'UNSUPPORTED_PROTOCOL',
    });
    expect(classifyVideoSource('/uploads/videos\\..\\secret.mp4').provider).toBe('invalid');
    expect(classifyVideoSource('/uploads/%2e%2e/secret.mp4').provider).toBe('invalid');
    expect(classifyVideoSource('https://drive.google.com/file/u/0/d/1BxiMVs0XRA5nFMdKvBd/view')).toEqual({
      provider: 'google-drive',
      fileId: '1BxiMVs0XRA5nFMdKvBd',
    });
  });

  it('HIGH-1: blocks local /uploads/assessment-assets/ access and non-video extensions (HTML/SVG) with zero path disclosure', async () => {
    // 1. Private assessment-assets/ must be rejected (404 uniform)
    mockLessonFindUnique.mockResolvedValueOnce({
      id: 'lesson-sec-1',
      courseId: 'c1',
      videoUrl: '/uploads/assessment-assets/p242-secret-exam.png',
      isPublished: true,
      deletedAt: null,
      course: { institutionId: 'inst-1', teacherId: 't1' },
    });
    const resPrivate = makeStreamRes();
    await streamLessonVideo(makeReq(), resPrivate);
    expect(resPrivate.statusCode).toBe(404);
    expect(JSON.stringify(resPrivate.body)).not.toContain('assessment-assets');
    expect(JSON.stringify(resPrivate.body)).not.toContain(uploadsRoot);

    // 2. Non-video HTML file in uploads/videos/ must be rejected (415)
    mockLessonFindUnique.mockResolvedValueOnce({
      id: 'lesson-sec-1',
      courseId: 'c1',
      videoUrl: '/uploads/videos/p242-evil.html',
      isPublished: true,
      deletedAt: null,
      course: { institutionId: 'inst-1', teacherId: 't1' },
    });
    const resHtml = makeStreamRes();
    await streamLessonVideo(makeReq(), resHtml);
    expect(resHtml.statusCode).toBe(415);
    expect(resHtml.body?.error).toBe('UNSUPPORTED_VIDEO_MEDIA_TYPE');
  });

  it('HIGH-3: rejects untrusted Google Drive MIME types (text/html, image/svg+xml, xml, js) and sets sandbox CSP on valid video', async () => {
    expect(validateDriveVideoMimeType('text/html')).toBeNull();
    expect(validateDriveVideoMimeType('image/svg+xml')).toBeNull();
    expect(validateDriveVideoMimeType('application/javascript')).toBeNull();
    expect(validateDriveVideoMimeType('application/vnd.google-apps.document')).toBeNull();
    expect(validateDriveVideoMimeType('video/mp4; codecs="avc1"')).toBe('video/mp4');

    mockLessonFindUnique.mockResolvedValue({
      id: 'lesson-sec-1',
      courseId: 'c1',
      videoUrl: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBd/view',
      isPublished: true,
      deletedAt: null,
      course: { institutionId: 'inst-1', teacherId: 't1' },
    });

    // Malicious metadata MIME type -> 415
    mockFetchDriveMeta.mockResolvedValueOnce({ id: '1BxiMVs0XRA5nFMdKvBd', mimeType: 'text/html', size: 100 });
    const resHtml = makeStreamRes();
    await streamLessonVideo(makeReq(), resHtml);
    expect(resHtml.statusCode).toBe(415);
    expect(resHtml.body?.error).toBe('DRIVE_UNSUPPORTED_MEDIA_TYPE');

    // Valid video -> 200 with strict CSP + no-store + nosniff
    mockFetchDriveMeta.mockResolvedValueOnce({ id: '1BxiMVs0XRA5nFMdKvBd', mimeType: 'video/mp4', size: 16 });
    mockOpenDriveStream.mockResolvedValueOnce({
      status: 200,
      contentType: 'video/mp4',
      contentLength: '16',
      stream: Readable.from([Buffer.from('0123456789abcdef')]),
    });
    const resOk = makeStreamRes();
    await streamLessonVideo(makeReq(), resOk);
    await new Promise((r) => setTimeout(r, 20));
    expect(resOk.statusCode).toBe(200);
    expect(resOk.headers['content-type']).toBe('video/mp4');
    expect(resOk.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
    expect(resOk.headers['cache-control']).toBe('private, no-store');
    expect(resOk.headers['x-content-type-options']).toBe('nosniff');
  });

  it('MEDIUM-4: bounds open-ended Drive Range (bytes=0-) to 5MB, rejects bytes=- when size=0, and emits Content-Range on 416', async () => {
    mockLessonFindUnique.mockResolvedValue({
      id: 'lesson-sec-1',
      courseId: 'c1',
      videoUrl: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBd/view',
      isPublished: true,
      deletedAt: null,
      course: { institutionId: 'inst-1', teacherId: 't1' },
    });

    // 100 MB file with open-ended bytes=0- -> bounded to 5MB (bytes=0-5242879)
    mockFetchDriveMeta.mockResolvedValueOnce({ id: '1BxiMVs0XRA5nFMdKvBd', mimeType: 'video/mp4', size: 100 * 1024 * 1024 });
    mockOpenDriveStream.mockResolvedValueOnce({
      status: 206,
      contentType: 'video/mp4',
      contentLength: '5242880',
      contentRange: `bytes 0-5242879/${100 * 1024 * 1024}`,
      stream: Readable.from([Buffer.from('chunk')]),
    });
    const resBounded = makeStreamRes();
    await streamLessonVideo(makeReq({ headers: { range: 'bytes=0-' } }), resBounded);
    expect(mockOpenDriveStream).toHaveBeenCalledWith('1BxiMVs0XRA5nFMdKvBd', 'bytes=0-5242879', expect.any(AbortSignal));

    // size=0 with empty bytes=- -> 416 with Content-Range
    mockFetchDriveMeta.mockResolvedValueOnce({ id: '1BxiMVs0XRA5nFMdKvBd', mimeType: 'video/mp4', size: 0 });
    const resEmptyRange = makeStreamRes();
    await streamLessonVideo(makeReq({ headers: { range: 'bytes=-' } }), resEmptyRange);
    expect(resEmptyRange.statusCode).toBe(416);
    expect(resEmptyRange.headers['content-range']).toBe('bytes */*');
  });

  it('MEDIUM-5: getLessonDetails strips raw Google Drive URLs from student responses and returns structured descriptors', async () => {
    mockLessonFindUnique.mockResolvedValueOnce({
      id: 'lesson-sec-1',
      title: 'درس محمي',
      courseId: 'c1',
      videoUrl: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBd/view',
      homeworkVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      pdfUrl: null,
      isPublished: true,
      scheduledPublishAt: null,
      prerequisiteAssessmentId: null,
      deletedAt: null,
      course: { id: 'c1', institutionId: 'inst-1', teacherId: 't1' },
      quizzes: [],
      progress: [],
    });

    const res = makeStreamRes();
    await getLessonDetails(
      makeReq({ user: { userId: 'student-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1' } }),
      res
    );
    expect(res.statusCode).toBe(200);
    expect(res.body.videoUrl).toBeNull();
    expect(res.body.homeworkVideoUrl).toBeNull();
    expect(res.body.videoProvider).toBe('google-drive');
    expect(res.body.hasVideo).toBe(true);
    expect(res.body.homeworkVideoProvider).toBe('youtube');
    expect(res.body.homeworkYoutubeVideoId).toBe('dQw4w9WgXcQ');
    expect(JSON.stringify(res.body)).not.toContain('drive.google.com');
    expect(JSON.stringify(res.body)).not.toContain('1BxiMVs0XRA5nFMdKvBd');
  });

  it('MEDIUM-3: updateVideoProgress enforces numeric bounds, deletedAt, and FR-04/05/07 hidden/locked lesson gating', async () => {
    // 1. Invalid progress > 100 -> 400
    const resBadPct = makeStreamRes();
    await updateVideoProgress(
      makeReq({
        user: { userId: 'student-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1' },
        body: { progress: 150, watched: true, lastTimestamp: 10 },
      }),
      resBadPct
    );
    expect(resBadPct.statusCode).toBe(400);

    // 2. Negative timestamp -> 400
    const resBadTs = makeStreamRes();
    await updateVideoProgress(
      makeReq({
        user: { userId: 'student-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1' },
        body: { progress: 50, lastTimestamp: -5 },
      }),
      resBadTs
    );
    expect(resBadTs.statusCode).toBe(400);

    // 3. Hidden lesson -> 403 LESSON_HIDDEN
    mockLessonFindUnique.mockResolvedValueOnce({
      id: 'lesson-sec-1',
      courseId: 'c1',
      deletedAt: null,
      isPublished: false,
      scheduledPublishAt: null,
      prerequisiteAssessmentId: null,
      course: { institutionId: 'inst-1', teacherId: 't1' },
    });
    const resHidden = makeStreamRes();
    await updateVideoProgress(
      makeReq({
        user: { userId: 'student-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1' },
        body: { progress: 100, watched: true, lastTimestamp: 50 },
      }),
      resHidden
    );
    expect(resHidden.statusCode).toBe(403);
    expect(resHidden.body?.code).toBe('LESSON_HIDDEN');
    expect(mockVideoProgressUpsert).not.toHaveBeenCalled();
  });
});
