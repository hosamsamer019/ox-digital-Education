import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'events';
import { Readable, Writable } from 'stream';

const mockLessonFindUnique = vi.fn();
const mockCheckEnrollment = vi.fn();
const mockIsDriveConfigured = vi.fn();
const mockFetchDriveMeta = vi.fn();
const mockOpenDriveStream = vi.fn();

vi.mock('../../packages/database/src/index.js', () => ({
  db: {
    lesson: { findUnique: (...args: any[]) => mockLessonFindUnique(...args) },
    assessmentAttempt: { findFirst: vi.fn() },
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
import { streamLessonVideo } from './src/controllers/course.controller.js';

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
  stream.setHeader = (k: string, v: string) => { headers[k.toLowerCase()] = v; };
  stream.status = (code: number) => { stream.statusCode = code; return stream; };
  stream.json = (payload: any) => { stream.body = payload; stream.headersSent = true; return stream; };
  stream.getBuffer = () => Buffer.concat(chunks);
  return stream;
}

function makeReq(overrides: Record<string, any> = {}) {
  const ee: any = new EventEmitter();
  return Object.assign(ee, {
    method: 'GET',
    params: { id: 'lesson-drv-1' },
    query: {},
    headers: {},
    user: {
      userId: 'stu-1',
      role: 'ONLINE_STUDENT',
      institutionId: 'inst-1',
      purpose: 'video-stream',
      lessonId: 'lesson-drv-1',
    },
    tenantContext: { institutionId: 'inst-1' },
    ...overrides,
  });
}

describe('Phase 2.4 — Provider Classifier & Mocked Google Drive API Streaming', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckEnrollment.mockResolvedValue(true);
    mockLessonFindUnique.mockResolvedValue({
      id: 'lesson-drv-1',
      title: 'درس درايف',
      order: 1,
      courseId: 'course-1',
      videoUrl: 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OGvE2upms/view',
      homeworkVideoUrl: null,
      pdfUrl: null,
      isPublished: true,
      scheduledPublishAt: null,
      prerequisiteAssessmentId: null,
      prerequisitePassingScore: null,
      deletedAt: null,
      course: { institutionId: 'inst-1', teacherId: 'teacher-1' },
    });
  });

  it('classifies Drive, YouTube, local, malformed, empty, and unsupported URLs strictly', () => {
    expect(classifyVideoSource('https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBd/view')).toEqual({
      provider: 'google-drive',
      fileId: '1BxiMVs0XRA5nFMdKvBd',
    });
    expect(classifyVideoSource('https://drive.google.com/open?id=1BxiMVs0XRA5nFMdKvBd')).toEqual({
      provider: 'google-drive',
      fileId: '1BxiMVs0XRA5nFMdKvBd',
    });
    expect(classifyVideoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
    });
    expect(classifyVideoSource('https://youtu.be/dQw4w9WgXcQ')).toEqual({
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
    });
    expect(classifyVideoSource('https://www.youtube.com/embed/dQw4w9WgXcQ')).toEqual({
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
    });
    expect(classifyVideoSource('https://www.youtube.com/watch?v=short').provider).toBe('invalid');
    expect(classifyVideoSource('https://evil.example/drive.google.com/file/d/12345678901').provider).toBe('unsupported');
    expect(classifyVideoSource('not-a-url').provider).toBe('invalid');
    expect(classifyVideoSource('').provider).toBe('empty');
    expect(classifyVideoSource(null).provider).toBe('empty');
  });

  it('fails closed with 503 DRIVE_API_NOT_CONFIGURED when Drive credentials are missing', async () => {
    mockIsDriveConfigured.mockReturnValue(false);
    const req = makeReq();
    const res = makeStreamRes();
    await streamLessonVideo(req, res);
    expect(res.statusCode).toBe(503);
    expect(res.body?.error).toBe('DRIVE_API_NOT_CONFIGURED');
    expect(JSON.stringify(res.body)).not.toContain('private_key');
  });

  it('MOCKED DRIVE API: supports HEAD, full GET, 206 byte-range, and 416 unsatisfiable range', async () => {
    mockIsDriveConfigured.mockReturnValue(true);
    mockFetchDriveMeta.mockResolvedValue({ id: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OGvE2upms', mimeType: 'video/mp4', size: 32 });

    // HEAD
    const resHead = makeStreamRes();
    await streamLessonVideo(makeReq({ method: 'HEAD' }), resHead);
    expect(resHead.statusCode).toBe(200);
    expect(resHead.headers['content-length']).toBe('32');
    expect(resHead.headers['accept-ranges']).toBe('bytes');
    expect(resHead.headers['cache-control']).toBe('private, no-store');

    // 206 Range
    const slice = Buffer.from('0123456789');
    mockOpenDriveStream.mockResolvedValueOnce({
      status: 206,
      contentType: 'video/mp4',
      contentLength: '10',
      contentRange: 'bytes 0-9/32',
      stream: Readable.from([slice]),
    });
    const res206 = makeStreamRes();
    await new Promise<void>((resolve) => {
      res206.on('finish', resolve);
      streamLessonVideo(makeReq({ headers: { range: 'bytes=0-9' } }), res206);
    });
    expect(res206.statusCode).toBe(206);
    expect(res206.headers['content-range']).toBe('bytes 0-9/32');
    expect(res206.getBuffer().equals(slice)).toBe(true);

    // 416 Out-of-bounds Range
    const res416 = makeStreamRes();
    await streamLessonVideo(makeReq({ headers: { range: 'bytes=100-200' } }), res416);
    expect(res416.statusCode).toBe(416);
    expect(res416.headers['content-range']).toBe('bytes */32');
  });

  it('MOCKED DRIVE API: handles 403 permission denied, 404 not found, timeout, and rejects YouTube proxy', async () => {
    mockIsDriveConfigured.mockReturnValue(true);

    mockFetchDriveMeta.mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'DRIVE_PERMISSION_DENIED' }));
    const res403 = makeStreamRes();
    await streamLessonVideo(makeReq(), res403);
    expect(res403.statusCode).toBe(502);
    expect(res403.body?.error).toBe('DRIVE_PERMISSION_DENIED');

    mockFetchDriveMeta.mockRejectedValueOnce(Object.assign(new Error('missing'), { code: 'DRIVE_FILE_NOT_FOUND' }));
    const res404 = makeStreamRes();
    await streamLessonVideo(makeReq(), res404);
    expect(res404.statusCode).toBe(404);

    mockFetchDriveMeta.mockRejectedValueOnce(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    const res504 = makeStreamRes();
    await streamLessonVideo(makeReq(), res504);
    expect(res504.statusCode).toBe(504);

    mockLessonFindUnique.mockResolvedValueOnce({
      id: 'lesson-drv-1',
      title: 'درس يوتيوب',
      order: 1,
      courseId: 'course-1',
      videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      isPublished: true,
      scheduledPublishAt: null,
      prerequisiteAssessmentId: null,
      prerequisitePassingScore: null,
      deletedAt: null,
      course: { institutionId: 'inst-1', teacherId: 'teacher-1' },
    });
    const resYt = makeStreamRes();
    await streamLessonVideo(makeReq(), resYt);
    expect(resYt.statusCode).toBe(400);
    expect(resYt.body?.error).toBe('YOUTUBE_REQUIRES_OFFICIAL_EMBED');
  });
});
