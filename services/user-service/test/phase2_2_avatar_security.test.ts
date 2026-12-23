import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Writable } from 'stream';

const mockUserFindUnique = vi.fn();

vi.mock('../../../packages/database/src/index.js', () => ({
  db: {
    user: {
      findUnique: (...args: any[]) => mockUserFindUnique(...args),
    },
  },
}));

import { BrdSubscriptionController } from '../src/controllers/brdSubscription.controller.js';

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
  stream.setHeader = (k: string, v: string) => {
    headers[k.toLowerCase()] = v;
  };
  stream.status = (code: number) => {
    stream.statusCode = code;
    return stream;
  };
  stream.json = (payload: any) => {
    stream.body = payload;
    return stream;
  };
  stream.getWrittenBuffer = () => Buffer.concat(chunks);
  return stream;
}

describe('Phase 2.2 — Avatar Authorization & Security Regression Suite', () => {
  let tmpDir: string;
  const prevAvatarDir = process.env.AVATAR_STORAGE_DIR;
  const validFilename = 'avatar_owner-1_73b33320-8cba-4b3c-9f8d-390fc3543529.png';

  beforeEach(() => {
    vi.clearAllMocks();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ox-p22-avatar-auth-'));
    process.env.AVATAR_STORAGE_DIR = tmpDir;
    fs.writeFileSync(path.join(tmpDir, validFilename), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  });

  afterEach(() => {
    if (prevAvatarDir === undefined) delete process.env.AVATAR_STORAGE_DIR;
    else process.env.AVATAR_STORAGE_DIR = prevAvatarDir;
    if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects unauthenticated request with 401', async () => {
    const req: any = { params: { filename: validFilename }, user: undefined };
    const res = makeStreamRes();
    await BrdSubscriptionController.getAvatar(req, res);
    expect(res.statusCode).toBe(401);
  });

  it('rejects invalid filename and path traversal attempts with 400', async () => {
    for (const bad of ['../.env', 'avatar_owner-1_../../etc/passwd.png', 'random.png', 'avatar_owner-1_short.png']) {
      const req: any = { params: { filename: bad }, user: { userId: 'owner-1', role: 'TEACHER', institutionId: 'inst-1' } };
      const res = makeStreamRes();
      await BrdSubscriptionController.getAvatar(req, res);
      expect(res.statusCode).toBe(400);
    }
  });

  it('allows authenticated owner to stream their own avatar with private cache headers', async () => {
    const req: any = { params: { filename: validFilename }, user: { userId: 'owner-1', role: 'ONLINE_STUDENT', institutionId: 'inst-1' } };
    const res = makeStreamRes();
    await new Promise<void>((resolve) => {
      res.on('finish', resolve);
      BrdSubscriptionController.getAvatar(req, res);
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['cache-control']).toContain('private');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.getWrittenBuffer().length).toBe(4);
  });

  it('allows same-institution TEACHER/ADMIN to view student avatar', async () => {
    mockUserFindUnique.mockResolvedValue({ id: 'owner-1', institutionId: 'inst-1', parentId: null, deletedAt: null });
    const req: any = { params: { filename: validFilename }, user: { userId: 'teacher-1', role: 'TEACHER', institutionId: 'inst-1' } };
    const res = makeStreamRes();
    await new Promise<void>((resolve) => {
      res.on('finish', resolve);
      BrdSubscriptionController.getAvatar(req, res);
    });
    expect(res.statusCode).toBe(200);
  });

  it('allows linked PARENT in same institution to view their child avatar', async () => {
    mockUserFindUnique.mockResolvedValue({ id: 'owner-1', institutionId: 'inst-1', parentId: 'parent-1', deletedAt: null });
    const req: any = { params: { filename: validFilename }, user: { userId: 'parent-1', role: 'PARENT', institutionId: 'inst-1' } };
    const res = makeStreamRes();
    await new Promise<void>((resolve) => {
      res.on('finish', resolve);
      BrdSubscriptionController.getAvatar(req, res);
    });
    expect(res.statusCode).toBe(200);
  });

  it('denies cross-institution user with 403 Forbidden', async () => {
    mockUserFindUnique.mockResolvedValue({ id: 'owner-1', institutionId: 'inst-1', parentId: null, deletedAt: null });
    const req: any = { params: { filename: validFilename }, user: { userId: 'other-admin', role: 'ADMIN', institutionId: 'inst-2' } };
    const res = makeStreamRes();
    await BrdSubscriptionController.getAvatar(req, res);
    expect(res.statusCode).toBe(403);
  });

  it('denies another student in same institution with 403 Forbidden', async () => {
    mockUserFindUnique.mockResolvedValue({ id: 'owner-1', institutionId: 'inst-1', parentId: null, deletedAt: null });
    const req: any = { params: { filename: validFilename }, user: { userId: 'student-2', role: 'ONLINE_STUDENT', institutionId: 'inst-1' } };
    const res = makeStreamRes();
    await BrdSubscriptionController.getAvatar(req, res);
    expect(res.statusCode).toBe(403);
  });

  it('returns 404 when avatar file does not exist on disk', async () => {
    const missing = 'avatar_owner-1_aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.png';
    const req: any = { params: { filename: missing }, user: { userId: 'owner-1', role: 'TEACHER', institutionId: 'inst-1' } };
    const res = makeStreamRes();
    await BrdSubscriptionController.getAvatar(req, res);
    expect(res.statusCode).toBe(404);
  });
});
