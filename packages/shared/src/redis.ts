import { createClient } from 'redis';
import { logger } from './logger.js';

let redisClient: ReturnType<typeof createClient> | null = null;

export const initRedis = async () => {
  if (redisClient) {
    return redisClient;
  }

  if (process.env.DISABLE_REDIS === 'true' || !process.env.REDIS_URL) {
    if (process.env.NODE_ENV === 'production' && process.env.DISABLE_REDIS !== 'true') {
      const msg = 'REDIS_URL not configured. Redis is strictly required in production for secure session and token handling.';
      logger.error(msg);
      throw new Error(msg);
    }
    logger.warn('Redis is disabled (DISABLE_REDIS=true or REDIS_URL unset). Falling back to in-memory store.');
    return null;
  }

  let client: ReturnType<typeof createClient> | null = null;
  try {
    client = createClient({
      url: process.env.REDIS_URL,
      socket: {
        // Phase 1.10 (SEC-10): Allow bounded reconnection whenever Redis is required
        // (production, staging, or configured REDIS_URL in local dev) so transient drops recover cleanly
        // while getUsableClient() fails closed (503) throughout the disconnected window.
        reconnectStrategy: (retries) => {
          if (!isRedisRequired()) {
            return false;
          }
          return Math.min(retries * 100, 3000);
        },
      },
    }) as ReturnType<typeof createClient>;

    client.on('error', (err) => {
      if (process.env.NODE_ENV === 'production') {
        logger.error('Redis Client Error', err);
      } else {
        logger.warn('Redis client error in development (ignoring for in-memory fallback): ' + (err?.message || 'ECONNREFUSED'));
      }
    });
    client.on('connect', () => logger.info('Redis connected successfully.'));

    await client.connect();
    redisClient = client;
    return redisClient;
  } catch (error) {
    redisClient = null;
    if (client && (client as any).isOpen) {
      try {
        await client.disconnect();
      } catch {
        // Disconnect cleanly
      }
    }
    if (process.env.NODE_ENV === 'production') {
      logger.error('CRITICAL: Failed to initialize Redis in production.', error);
      throw error;
    }
    logger.warn('Redis is not available in development. Falling back to in-memory store.');
    return null;
  }
};

export const getRedisClient = () => redisClient;

/**
 * Phase 1.8 (SEC-10): Error raised when the authoritative session/revocation store is required but unusable.
 * HTTP middlewares map this to 503 (fail-closed) instead of treating a missing store as "not revoked".
 */
export class SessionStoreUnavailableError extends Error {
  code = 'SESSION_STORE_UNAVAILABLE';
  status = 503;
  constructor(message = 'Session revocation store (Redis) is unavailable') {
    super(message);
    this.name = 'SessionStoreUnavailableError';
  }
}

export const isSessionStoreUnavailableError = (err: unknown): boolean =>
  Boolean(err) && ((err as any).code === 'SESSION_STORE_UNAVAILABLE' || err instanceof SessionStoreUnavailableError);

/**
 * Phase 1.8 (SEC-10): Redis is REQUIRED (no silent in-memory fallback) when:
 *  - NODE_ENV === 'production' (always), or
 *  - a REDIS_URL is configured and Redis is not explicitly disabled (DISABLE_REDIS !== 'true').
 * The isolated per-process in-memory fallback is permitted ONLY for explicit local/test runs without Redis
 * (DISABLE_REDIS=true, REDIS_URL unset, or NODE_ENV=test), because it can never observe revocations
 * performed by other services.
 */
export const isRedisRequired = (): boolean => {
  if (process.env.NODE_ENV === 'production') return true;
  if (process.env.NODE_ENV === 'test') return false;
  if (process.env.DISABLE_REDIS === 'true') return false;
  return Boolean(process.env.REDIS_URL);
};

/**
 * Phase 1.10 (SEC-10): Pre-flight check before password/security mutations so a known Redis outage
 * fails closed (503 SESSION_STORE_UNAVAILABLE) BEFORE committing PostgreSQL changes.
 */
export const assertSessionStoreAvailable = (operation: string = 'session revocation') => {
  if (getUsableClient()) return;
  assertFallbackAllowed(operation);
};

/**
 * Phase 1.10 (SEC-10): Atomically claim a refresh token's JTI exactly once using Redis SET NX EX.
 * Returns `true` if this caller claimed the JTI (first use), or `false` if already claimed/blocklisted.
 * Prevents concurrent refresh-token replay races from minting multiple token chains.
 */
export const claimTokenJtiOnce = async (jti: string, expiresInSecs: number): Promise<boolean> => {
  const client = getUsableClient();
  if (client) {
    try {
      const key = `blocklist:jti:${jti}`;
      if (typeof (client as any).set === 'function') {
        const result = await (client as any).set(key, 'true', { NX: true, EX: expiresInSecs });
        return result === 'OK' || result === true;
      }
      // Compatibility fallback for minimal fake clients that only expose get/setEx
      const existing = await client.get(key);
      if (existing === 'true') return false;
      await client.setEx(key, expiresInSecs, 'true');
      return true;
    } catch (err) {
      logger.error('Redis claimTokenJtiOnce error:', err);
      assertFallbackAllowed('atomic token rotation');
    }
  } else {
    assertFallbackAllowed('atomic token rotation');
  }
  const now = Date.now();
  const existingExpiry = memoryBlocklist.get(jti);
  if (existingExpiry && existingExpiry > now) {
    return false;
  }
  memoryBlocklist.set(jti, now + expiresInSecs * 1000);
  return true;
};

/** Returns the shared client ONLY if it is connected and ready; a disconnected client is never used. */
const getUsableClient = () => {
  if (!redisClient) return null;
  return (redisClient as any).isReady === true ? redisClient : null;
};

const assertFallbackAllowed = (operation: string) => {
  if (isRedisRequired()) {
    throw new SessionStoreUnavailableError(`Redis is required for ${operation} but is not connected`);
  }
};

/**
 * Phase 1.8 (SEC-10): Initialize Redis for a service BEFORE it accepts protected HTTP/Socket.IO traffic.
 * - Production: throws (caller must exit) if Redis cannot be initialized.
 * - Non-production with REDIS_URL configured: logs a loud error; revocation-sensitive auth then fails closed (503).
 * - Explicitly disabled / unconfigured local runs: in-memory fallback (logged).
 */
export const initRedisForService = async (serviceName: string) => {
  try {
    const client = await initRedis();
    if (!client && isRedisRequired()) {
      const msg = `[${serviceName}] Redis is required but unavailable. Revocation-sensitive authentication will fail closed (503) until Redis is reachable.`;
      logger.error(msg);
      if (process.env.NODE_ENV === 'production') {
        throw new SessionStoreUnavailableError(msg);
      }
    } else if (client) {
      logger.info(`[${serviceName}] Redis session store initialized.`);
    }
    return client;
  } catch (err) {
    logger.error(`[${serviceName}] Failed to initialize Redis session store.`, err);
    if (process.env.NODE_ENV === 'production') {
      throw err;
    }
    return null;
  }
};

/**
 * Test-only seam (guarded): lets behavioral tests inject a fake Redis client so the REAL revocation
 * functions and REAL middlewares are exercised. Throws outside NODE_ENV=test.
 */
export const __setRedisClientForTesting = (client: any) => {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('__setRedisClientForTesting is only available when NODE_ENV=test');
  }
  redisClient = client;
};

export const closeRedis = async () => {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      // Disconnect cleanly
    }
    redisClient = null;
  }
};

/**
 * JTI Blocklist Strategy:
 * When a user logs out, we take their refresh token's JTI and add it to Redis with an expiration 
 * matching the token's remaining TTL.
 */
const memoryResetStore = new Map<string, { email: string; expiresAt: number }>();
const memoryBlocklist = new Map<string, number>();
const memoryUserRevokedBefore = new Map<string, { revokedAtSec: number; expiresAtMs: number }>();

/**
 * SEC-10: User-level session revocation timestamp (stored in Redis, no DB schema change).
 * Any access or refresh token with `iat <= revokedAtSec` is rejected.
 */
export const revokeAllUserSessions = async (userId: string, ttlSeconds: number = 7 * 24 * 60 * 60) => {
  const revokedAtSec = Math.floor(Date.now() / 1000);
  const client = getUsableClient();
  if (client) {
    try {
      await client.setEx(`revoked_before:user:${userId}`, ttlSeconds, String(revokedAtSec));
      return revokedAtSec;
    } catch (err) {
      logger.error('Redis revokeAllUserSessions error:', err);
      assertFallbackAllowed('user session revocation');
    }
  } else {
    assertFallbackAllowed('user session revocation');
  }
  memoryUserRevokedBefore.set(userId, { revokedAtSec, expiresAtMs: Date.now() + ttlSeconds * 1000 });
  return revokedAtSec;
};

export const isSessionRevokedForUser = async (userId: string, tokenIatSeconds?: number): Promise<boolean> => {
  if (!userId) return false;
  // Phase 1.8: a token without a numeric iat cannot be compared against a revocation timestamp -> treat as revoked (fail closed)
  if (typeof tokenIatSeconds !== 'number' || !Number.isFinite(tokenIatSeconds)) return true;
  const client = getUsableClient();
  if (client) {
    try {
      const val = await client.get(`revoked_before:user:${userId}`);
      if (!val) return false;
      const revokedAtSec = Number(val);
      return Number.isFinite(revokedAtSec) && tokenIatSeconds <= revokedAtSec;
    } catch (err) {
      logger.error('Redis isSessionRevokedForUser error:', err);
      assertFallbackAllowed('user session revocation check');
    }
  } else {
    assertFallbackAllowed('user session revocation check');
  }
  const entry = memoryUserRevokedBefore.get(userId);
  if (entry && entry.expiresAtMs > Date.now()) {
    return tokenIatSeconds <= entry.revokedAtSec;
  }
  return false;
};

export const blocklistToken = async (jti: string, expiresInSecs: number) => {
  const client = getUsableClient();
  if (client) {
    try {
      await client.setEx(`blocklist:jti:${jti}`, expiresInSecs, 'true');
      return;
    } catch (err) {
      logger.error('Redis blocklist error:', err);
      assertFallbackAllowed('token revocation');
    }
  } else {
    assertFallbackAllowed('token revocation');
  }
  memoryBlocklist.set(jti, Date.now() + expiresInSecs * 1000);
};

export const isTokenBlocklisted = async (jti: string): Promise<boolean> => {
  const client = getUsableClient();
  if (client) {
    try {
      const exists = await client.get(`blocklist:jti:${jti}`);
      return exists === 'true';
    } catch (err) {
      logger.error('Redis blocklist check error:', err);
      assertFallbackAllowed('token revocation check');
    }
  } else {
    assertFallbackAllowed('token revocation check');
  }
  const expiry = memoryBlocklist.get(jti);
  if (expiry && expiry > Date.now()) {
    return true;
  }
  return false;
};

export const setPasswordResetToken = async (tokenHash: string, email: string, ttlSeconds: number = 3600) => {
  const client = getUsableClient();
  if (client) {
    try {
      await client.setEx(`reset:${tokenHash}`, ttlSeconds, email);
      return;
    } catch (err) {
      logger.error('Redis setPasswordResetToken error:', err);
      assertFallbackAllowed('password reset token storage');
    }
  } else {
    assertFallbackAllowed('password reset token storage');
  }
  memoryResetStore.set(tokenHash, { email, expiresAt: Date.now() + ttlSeconds * 1000 });
};

export const getPasswordResetEmail = async (tokenHash: string): Promise<string | null> => {
  const client = getUsableClient();
  if (client) {
    try {
      const email = await client.get(`reset:${tokenHash}`);
      if (email) return email;
      return null;
    } catch (err) {
      logger.error('Redis getPasswordResetEmail error:', err);
      assertFallbackAllowed('password reset token retrieval');
    }
  } else {
    assertFallbackAllowed('password reset token retrieval');
  }
  const mem = memoryResetStore.get(tokenHash);
  if (mem && mem.expiresAt > Date.now()) {
    return mem.email;
  }
  return null;
};

export const deletePasswordResetToken = async (tokenHash: string) => {
  const client = getUsableClient();
  if (client) {
    try {
      await client.del(`reset:${tokenHash}`);
      return;
    } catch (err) {
      logger.error('Redis deletePasswordResetToken error:', err);
      assertFallbackAllowed('password reset token deletion');
    }
  } else {
    assertFallbackAllowed('password reset token deletion');
  }
  memoryResetStore.delete(tokenHash);
};

