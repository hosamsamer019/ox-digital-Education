import express, { Express, Request, RequestHandler, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { SAFE_STATIC_UPLOAD_EXTENSIONS } from './upload.middleware.js';

/**
 * Phase 1.8 (SEC-05): Secure /uploads hosting.
 *
 * Root cause of the Phase 1.7 bypass: the previous guard compared the RAW decoded string prefix
 * (`assessment-assets/...`) while `send` normalized dot segments, so `/uploads/./assessment-assets/<uuid>.png`
 * (or `%2e`) slipped past the prefix check and was served without authentication.
 *
 * This guard decides on the RESOLVED (and, when the file exists, REAL) filesystem path, rejects any
 * dot / dotfile / encoded / backslash / NTFS-alias segment, and NEVER lets the static handler reach a
 * private directory. Private assessment assets are reachable exclusively through the authenticated,
 * authorization-aware controller.
 */

export const PRIVATE_UPLOAD_SUBDIRECTORIES = ['assessment-assets'] as const;

const normalizeForCompare = (p: string) => (process.platform === 'win32' ? p.toLowerCase() : p);

/** True when `child` is `parent` itself or located inside it (no string-prefix tricks). */
export const isPathWithin = (child: string, parent: string): boolean => {
  const rel = path.relative(normalizeForCompare(path.resolve(parent)), normalizeForCompare(path.resolve(child)));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

const safeRealpath = (p: string): string | null => {
  try {
    const native = (fs.realpathSync as any).native;
    return typeof native === 'function' ? native(p) : fs.realpathSync(p);
  } catch {
    return null;
  }
};

/** Decode once and validate every path segment. Returns safe segments or null when the path must be rejected. */
export const parseSafeUploadSegments = (rawPath: string): string[] | null => {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPath || '');
  } catch {
    return null;
  }
  // Residual percent-encoding means the input was double-encoded (e.g. %252e) -> reject outright
  if (!decoded || /%[0-9a-f]{2}/i.test(decoded) || decoded.includes('\0') || decoded.includes('\\')) {
    return null;
  }
  const segments = decoded.split('/').filter((s) => s.length > 0);
  if (segments.length === 0) return null;
  for (const seg of segments) {
    if (seg === '.' || seg === '..' || seg.startsWith('.')) return null; // dot segments & dotfiles
    if (seg.includes(':')) return null; // NTFS alternate data streams / drive letters
    if (/[.\s]$/.test(seg)) return null; // Windows trailing dot/space aliasing (e.g. "assessment-assets.")
  }
  return segments;
};

export const createSafeUploadsGuard = (uploadsRoot: string): RequestHandler => {
  const root = path.resolve(uploadsRoot);
  const privateDirs = PRIVATE_UPLOAD_SUBDIRECTORIES.map((d) => path.join(root, d));

  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(404).json({ message: 'Not found' });
    }
    const segments = parseSafeUploadSegments(req.path || '');
    if (!segments) {
      return res.status(400).json({ message: 'Invalid file path' });
    }

    const resolved = path.resolve(root, ...segments);
    if (resolved === root || !isPathWithin(resolved, root)) {
      return res.status(403).json({ message: 'Forbidden file path' });
    }
    // Uniform 404: never confirm whether a private asset exists on disk
    if (privateDirs.some((dir) => isPathWithin(resolved, dir))) {
      return res.status(404).json({ message: 'Not found' });
    }

    const ext = path.extname(resolved).toLowerCase();
    if (!SAFE_STATIC_UPLOAD_EXTENSIONS.has(ext)) {
      return res.status(403).json({ message: 'Forbidden file type' });
    }

    // Symlink / junction boundary: the REAL target must stay inside uploads and outside private dirs
    const real = safeRealpath(resolved);
    if (real) {
      const realRoot = safeRealpath(root) || root;
      if (!isPathWithin(real, realRoot)) {
        return res.status(403).json({ message: 'Forbidden file path' });
      }
      const realPrivateDirs = privateDirs.map((d) => safeRealpath(d) || d);
      if (realPrivateDirs.some((dir) => isPathWithin(real, dir))) {
        return res.status(404).json({ message: 'Not found' });
      }
    }
    return next();
  };
};

/**
 * Mounts the authorized private-asset route FIRST and then the hardened public static handler.
 * `authorizedAssetHandlers` must authenticate and authorize (e.g. verifyToken + serveAuthorizedAssessmentAsset).
 */
export const mountSecureUploads = (app: Express, uploadsRoot: string, authorizedAssetHandlers: RequestHandler[]) => {
  const root = path.resolve(uploadsRoot);
  app.get('/uploads/assessment-assets/:filename', ...authorizedAssetHandlers);
  app.use('/uploads', createSafeUploadsGuard(root), express.static(root, {
    dotfiles: 'deny',
    index: false,
    redirect: false,
    setHeaders: (res, filePath) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      if (path.extname(filePath).toLowerCase() === '.pdf') {
        res.setHeader('Content-Disposition', 'attachment');
      }
    }
  }));
};
