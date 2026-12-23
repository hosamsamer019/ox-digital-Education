import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import { Writable } from 'stream';

const mockLessonFindUnique = vi.fn();
const mockCheckEnrollment = vi.fn();
const mockAssessmentAttemptFindFirst = vi.fn();

vi.mock('../../packages/database/src/index.js', () => ({
  db: {
    lesson: { findUnique: (...args: any[]) => mockLessonFindUnique(...args) },
    assessmentAttempt: { findFirst: (...args: any[]) => mockAssessmentAttemptFindFirst(...args) },
  },
}));

vi.mock('./src/utils/enrollment.js', () => ({
  checkUserEnrollment: (...args: any[]) => mockCheckEnrollment(...args),
}));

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
  stream.redirect = (url: string) => {
    stream.statusCode = 302;
    headers['location'] = url;
    stream.headersSent = true;
    return stream;
  };
  stream.getBuffer = () => Buffer.concat(chunks);
  return stream;
}

function makeReq(overrides: Record<string, any> = {}) {
  const ee: any = new EventEmitter();
  return Object.assign(ee, {
    method: 'GET',
    params: { id: 'lesson-1' },
    query: {},
    headers: {},
    user: {
      userId: 'stu-1',
      role: 'ONLINE_STUDENT',
      institutionId: 'inst-1',
      purpose: 'video-stream',
      lessonId: 'lesson-1',
    },
    tenantContext: { institutionId: 'inst-1' },
    ...overrides,
  });
}

describe('Phase 2.3 — Secure In-Platform Byte-Range Video Streaming', () => {
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  const fixtureName = 'p23_test_fixture_stream.mp4';
  const fixturePath = path.join(uploadsDir, fixtureName);
  const fixtureBytes = Buffer.alloc(64);
  for (let i = 0; i < 64; i++) fixtureBytes[i] = i;

  beforeEach(() => {
    vi.clearAllMocks();
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    fs.writeFileSync(fixturePath, fixtureBytes);

    mockCheckEnrollment.mockResolvedValue(true);
    mockLessonFindUnique.mockResolvedValue({
      id: 'lesson-1',
      title: 'درس اختبار',
      order: 1,
      courseId: 'course-1',
      videoUrl: `/uploads/${fixtureName}`,
      homeworkVideoUrl: `/uploads/${fixtureName}`,
      pdfUrl: null,
      isPublished: true,
      scheduledPublishAt: null,
      prerequisiteAssessmentId: null,
      prerequisitePassingScore: null,
      deletedAt: null,
      course: { institutionId: 'inst-1', teacherId: 'teacher-1' },
    });
  });

  afterEach(() => {
    if (fs.existsSync(fixturePath)) fs.unlinkSync(fixturePath);
  });

  it('rejects ordinary API JWT (missing video-stream purpose) with 401', async () => {
    const req = makeReq({ user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1' } });
    const res = makeStreamRes();
    await streamLessonVideo(req, res);
    expect(res.statusCode).toBe(401);
    expect(res.body?.code).toBe('VIDEO_TICKET_REQUIRED');
  });

  it('rejects ticket scoped to a different lessonId with 403', async () => {
    const req = makeReq({ params: { id: 'lesson-2' } });
    const res = makeStreamRes();
    await streamLessonVideo(req, res);
    expect(res.statusCode).toBe(403);
  });

  it('rejects unenrolled student with 403', async () => {
    mockCheckEnrollment.mockResolvedValueOnce(false);
    const req = makeReq();
    const res = makeStreamRes();
    await streamLessonVideo(req, res);
    expect(res.statusCode).toBe(403);
  });

  it('rejects unpublished lesson for student with 403', async () => {
    mockLessonFindUnique.mockResolvedValueOnce({
      id: 'lesson-1',
      title: 'درس مخفي',
      order: 1,
      courseId: 'course-1',
      videoUrl: `/uploads/${fixtureName}`,
      isPublished: false,
      scheduledPublishAt: null,
      prerequisiteAssessmentId: null,
      prerequisitePassingScore: null,
      deletedAt: null,
      course: { institutionId: 'inst-1', teacherId: 'teacher-1' },
    });
    const req = makeReq();
    const res = makeStreamRes();
    await streamLessonVideo(req, res);
    expect(res.statusCode).toBe(403);
  });

  it('supports HEAD request with Accept-Ranges, Content-Length, and private no-store caching', async () => {
    const req = makeReq({ method: 'HEAD' });
    const res = makeStreamRes();
    await streamLessonVideo(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.headers['accept-ranges']).toBe('bytes');
    expect(res.headers['content-length']).toBe('64');
    expect(res.headers['content-type']).toBe('video/mp4');
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.getBuffer().length).toBe(0);
  });

  it('streams full file (200 OK) when no Range header is sent', async () => {
    const req = makeReq();
    const res = makeStreamRes();
    await new Promise<void>((resolve) => {
      res.on('finish', resolve);
      streamLessonVideo(req, res);
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-length']).toBe('64');
    expect(res.getBuffer().equals(fixtureBytes)).toBe(true);
  });

  it('streams exact byte range (206 Partial Content) for Range: bytes=0-9', async () => {
    const req = makeReq({ headers: { range: 'bytes=0-9' } });
    const res = makeStreamRes();
    await new Promise<void>((resolve) => {
      res.on('finish', resolve);
      streamLessonVideo(req, res);
    });
    expect(res.statusCode).toBe(206);
    expect(res.headers['content-range']).toBe('bytes 0-9/64');
    expect(res.headers['content-length']).toBe('10');
    expect(res.getBuffer().equals(fixtureBytes.subarray(0, 10))).toBe(true);
  });

  it('rejects malformed or out-of-bounds Range with 416 Range Not Satisfiable', async () => {
    for (const badRange of ['bytes=abc-def', 'bytes=500-600', 'bytes=20-10']) {
      const req = makeReq({ headers: { range: badRange } });
      const res = makeStreamRes();
      await streamLessonVideo(req, res);
      expect(res.statusCode).toBe(416);
      expect(res.headers['content-range']).toBe('bytes */64');
    }
  });

  it('supports variant=homework streaming and blocks path traversal with 400', async () => {
    const reqOk = makeReq({ query: { variant: 'homework' }, headers: { range: 'bytes=10-19' } });
    const resOk = makeStreamRes();
    await new Promise<void>((resolve) => {
      resOk.on('finish', resolve);
      streamLessonVideo(reqOk, resOk);
    });
    expect(resOk.statusCode).toBe(206);
    expect(resOk.getBuffer().equals(fixtureBytes.subarray(10, 20))).toBe(true);

    mockLessonFindUnique.mockResolvedValueOnce({
      id: 'lesson-1',
      title: 'Traversal Attempt',
      order: 1,
      courseId: 'course-1',
      videoUrl: '/uploads/../../.env',
      isPublished: true,
      scheduledPublishAt: null,
      prerequisiteAssessmentId: null,
      prerequisitePassingScore: null,
      deletedAt: null,
      course: { institutionId: 'inst-1', teacherId: 'teacher-1' },
    });
    const reqBad = makeReq();
    const resBad = makeStreamRes();
    await streamLessonVideo(reqBad, resBad);
    expect(resBad.statusCode).toBe(400);
  });

  it('never redirects off-platform (302) for unsupported external video URLs', async () => {
    mockLessonFindUnique.mockResolvedValueOnce({
      id: 'lesson-1',
      title: 'External URL',
      order: 1,
      courseId: 'course-1',
      videoUrl: 'https://example.com/external-watch',
      isPublished: true,
      scheduledPublishAt: null,
      prerequisiteAssessmentId: null,
      prerequisitePassingScore: null,
      deletedAt: null,
      course: { institutionId: 'inst-1', teacherId: 'teacher-1' },
    });
    const req = makeReq();
    const res = makeStreamRes();
    await streamLessonVideo(req, res);
    expect(res.statusCode).toBe(400);
    expect(res.body?.error).toBe('UNSUPPORTED_IN_PLATFORM_MEDIA_SOURCE');
    expect(res.headers['location']).toBeUndefined();
  });
});
