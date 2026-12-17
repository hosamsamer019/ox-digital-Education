import path from 'path';
import fs from 'fs';
import { Response } from 'express';
import { db } from '../../../../packages/database/src/index.js';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import { checkUserEnrollment } from '../utils/enrollment.js';
import { isPathWithin } from '../middlewares/staticUploads.middleware.js';
import { fetchPrivateCloudAssetBuffer, getActiveBackend } from '../services/storage.adapter.js';

// Strict UUID + allowlisted image extension only (prevents path traversal and active content)
const SAFE_ASSESSMENT_ASSET_FILENAME = /^[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$/i;

/**
 * SEC-05: Authorization-aware private assessment asset retrieval controller.
 * Replaces static serving of /uploads/assessment-assets/* with authoritative
 * institution, role, and assessment/course ownership verification.
 * Returns uniform 404 on cross-tenant/unauthorized asset lookups to prevent existence disclosure.
 */
export const serveAuthorizedAssessmentAsset = async (req: AuthRequest, res: Response) => {
  try {
    const filename = String(req.params.filename || '').trim();
    if (!filename || !SAFE_ASSESSMENT_ASSET_FILENAME.test(filename) || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return res.status(400).json({ message: 'Invalid asset filename' });
    }

    const callerId = req.user?.userId;
    const callerRole = (req.user?.role || '').toUpperCase();
    const callerInstitutionId = (req as any).tenantContext?.institutionId || req.user?.institutionId;
    if (!callerId) {
      return res.status(401).json({ message: 'Authentication token required' });
    }
    if (!callerInstitutionId || typeof callerInstitutionId !== 'string' || !callerInstitutionId.trim()) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }

    const storageKey = `assessment-assets/${filename}`;
    const asset = await (db as any).temporaryAsset.findFirst({
      where: { storageKey, deletedAt: null },
      include: {
        assessment: {
          select: {
            id: true,
            teacherId: true,
            courseId: true,
            course: {
              select: {
                id: true,
                institutionId: true,
                teacherId: true,
              },
            },
          },
        },
      },
    });

    // Fail closed with uniform 404 when asset is unlinked or belongs to another institution
    if (!asset || !asset.assessment || !asset.assessment.course) {
      return res.status(404).json({ message: 'Asset not found' });
    }
    if (asset.assessment.course.institutionId !== callerInstitutionId) {
      return res.status(404).json({ message: 'Asset not found' });
    }

    // Role-specific authorization within the same institution
    const isPrimaryManager = callerRole === 'ADMIN' && req.user?.isPrimaryManager === true;
    if (isPrimaryManager) {
      // Authorized within institution
    } else if (callerRole === 'TEACHER') {
      const ownsAssessment =
        asset.assessment.teacherId === callerId ||
        asset.assessment.course.teacherId === callerId;
      if (!ownsAssessment) {
        return res.status(404).json({ message: 'Asset not found' });
      }
    } else if (callerRole.includes('STUDENT') || callerRole === 'PARENT') {
      if (!asset.assessment.courseId) {
        return res.status(404).json({ message: 'Asset not found' });
      }
      const isEnrolled = await checkUserEnrollment(req.user, asset.assessment.courseId);
      if (!isEnrolled) {
        return res.status(404).json({ message: 'Asset not found' });
      }
    } else {
      return res.status(404).json({ message: 'Asset not found' });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');

    // Phase 1.8 (SEC-05): When cloud storage (r2/supabase) is active, proxy through this authenticated
    // controller without ever issuing or falling back to a public bucket URL.
    if (getActiveBackend() !== 'local') {
      const cloudObj = await fetchPrivateCloudAssetBuffer(storageKey);
      if (!cloudObj) {
        return res.status(404).json({ message: 'Asset not found' });
      }
      res.setHeader('Content-Type', asset.mimeType || cloudObj.contentType);
      return res.send(cloudObj.buffer);
    }

    // Safe filesystem resolution strictly inside uploads/assessment-assets (resolved + real path boundary)
    const assetsDir = path.resolve(process.cwd(), 'uploads', 'assessment-assets');
    const resolvedPath = path.resolve(assetsDir, filename);
    if (!isPathWithin(resolvedPath, assetsDir) || resolvedPath === assetsDir || !fs.existsSync(resolvedPath)) {
      return res.status(404).json({ message: 'Asset not found' });
    }
    // Phase 1.8 (SEC-05): symlink/junction boundary check on the REAL path
    let realPath: string;
    try {
      realPath = fs.realpathSync(resolvedPath);
      const realAssetsDir = fs.realpathSync(assetsDir);
      if (!isPathWithin(realPath, realAssetsDir) || realPath === realAssetsDir) {
        return res.status(404).json({ message: 'Asset not found' });
      }
    } catch {
      return res.status(404).json({ message: 'Asset not found' });
    }

    return res.sendFile(realPath);
  } catch (error) {
    return res.status(500).json({ message: 'Error retrieving asset' });
  }
};
