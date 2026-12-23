import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

const mockUserUpdate = vi.fn();
const mockEnrollmentFindMany = vi.fn();

vi.mock('../../../packages/database/src/index.js', () => ({
  db: {
    user: {
      update: (...args: any[]) => mockUserUpdate(...args),
    },
    courseEnrollment: {
      findMany: (...args: any[]) => mockEnrollmentFindMany(...args),
    },
  },
}));

import { BrdSubscriptionController } from '../src/controllers/brdSubscription.controller.js';
import { getRisks } from '../src/controllers/user.controller.js';

// Valid 1x1 transparent PNG (67 bytes)
const VALID_1X1_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('Phase 2.1 — User Service Runtime Stabilization', () => {
  let tmpAvatarDir: string;
  const prevAvatarDir = process.env.AVATAR_STORAGE_DIR;

  beforeEach(() => {
    vi.clearAllMocks();
    tmpAvatarDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ox-p21-avatar-test-'));
    process.env.AVATAR_STORAGE_DIR = tmpAvatarDir;
  });

  afterEach(() => {
    if (prevAvatarDir === undefined) {
      delete process.env.AVATAR_STORAGE_DIR;
    } else {
      process.env.AVATAR_STORAGE_DIR = prevAvatarDir;
    }
    if (fs.existsSync(tmpAvatarDir)) {
      fs.rmSync(tmpAvatarDir, { recursive: true, force: true });
    }
  });

  it('DEF-05: uploadProfilePicture succeeds when invoked as an unbound Express callback (this === undefined)', async () => {
    mockUserUpdate.mockResolvedValue({ id: 'u-1', profilePictureUrl: '/api/users/avatars/test.png' });

    const req: any = {
      user: { userId: 'u-1', role: 'ADMIN', institutionId: 'inst-1', isPrimaryManager: true },
      body: {
        base64Data: VALID_1X1_PNG_BASE64,
        mimeType: 'image/png',
      },
    };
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

    // Invoke detached (exactly how Express calls router.post(..., BrdSubscriptionController.uploadProfilePicture))
    const unboundHandler = BrdSubscriptionController.uploadProfilePicture;
    await unboundHandler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body?.success).toBe(true);
    expect(res.body?.profilePictureUrl).toMatch(/^\/api\/users\/avatars\/avatar_u-1_[a-f0-9-]+\.png$/);
    expect(res.body?.dimensions).toEqual({ width: 1, height: 1 });
    expect(mockUserUpdate).toHaveBeenCalledTimes(1);
  });

  it('DEF-05: getAvatarCandidateDirs does not include /app/storage/avatars on Windows', () => {
    const dirs = BrdSubscriptionController.getAvatarCandidateDirs();
    if (process.platform === 'win32') {
      expect(dirs).not.toContain('/app/storage/avatars');
    }
    expect(dirs).toContain(path.resolve(tmpAvatarDir));
  });

  it('DEF-04: getRisks uses explicit select on course, lessons, and student (no Course.order or password over-fetch)', async () => {
    mockEnrollmentFindMany.mockResolvedValue([]);

    const req: any = {
      user: { userId: 'mgr-1', role: 'ADMIN', institutionId: 'inst-1', isPrimaryManager: true },
    };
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

    await getRisks(req, res);

    expect(res.statusCode).toBe(200);
    expect(mockEnrollmentFindMany).toHaveBeenCalledTimes(1);
    const queryArg = mockEnrollmentFindMany.mock.calls[0][0];
    expect(queryArg.select).toBeDefined();
    expect(queryArg.include).toBeUndefined();
    expect(queryArg.select.course.select).toBeDefined();
    expect(queryArg.select.course.select.order).toBeUndefined();
    expect(queryArg.select.course.select.lessons.select).toBeDefined();
    expect(queryArg.select.student.select.password).toBeUndefined();
  });
});
