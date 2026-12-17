import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

/**
 * Phase 1.8: Safe environment-file discovery for ai-service.
 *
 * Root cause (Phase 1.7): ai-service unconditionally probed `.env.production`, `../.env.production`,
 * and `../../.env.production`, so any variable missing from the local service `.env` was silently
 * backfilled from production configuration during local development.
 *
 * Rules:
 *  - Explicit process environment variables always win (dotenv never overrides existing values).
 *  - `.env.production` files are considered ONLY when the runtime explicitly sets NODE_ENV=production.
 *  - Non-production runs load ONLY the service-local `.env` (cwd or services/ai-service when run from repo root);
 *    parent-directory env files are never probed.
 *  - Only file paths are logged, never values.
 */
export const resolveAiServiceEnvCandidates = (cwd: string, nodeEnv: string | undefined): string[] => {
  if (nodeEnv === 'production') {
    return [
      path.resolve(cwd, '.env.production'),
      path.resolve(cwd, '.env'),
      '/app/.env.production',
      '/app/.env',
    ];
  }
  return [
    path.resolve(cwd, '.env'),
    path.resolve(cwd, 'services/ai-service/.env'),
  ];
};

export const loadAiServiceEnv = (
  cwd: string = process.cwd(),
  nodeEnv: string | undefined = process.env.NODE_ENV,
  existsSync: (p: string) => boolean = fs.existsSync,
  configure: (opts: { path: string }) => unknown = (opts) => dotenv.config(opts),
): string[] => {
  const loaded: string[] = [];
  for (const envPath of resolveAiServiceEnvCandidates(cwd, nodeEnv)) {
    try {
      if (existsSync(envPath)) {
        configure({ path: envPath });
        loaded.push(envPath);
      }
    } catch {
      // Ignore unreadable files; validateEnv() reports missing required configuration explicitly
    }
  }
  return loaded;
};
