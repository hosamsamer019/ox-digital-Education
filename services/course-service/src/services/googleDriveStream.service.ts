import crypto from 'node:crypto';
import fs from 'node:fs';
import { Readable } from 'node:stream';

const DRIVE_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3/files';
const UPSTREAM_TIMEOUT_MS = 15000;
const METADATA_CACHE_TTL_MS = 5 * 60 * 1000;
const METADATA_CACHE_MAX_ENTRIES = 500;

/**
 * Phase 2.4.2 (HIGH-3): Strict allowlist of streamable video MIME types.
 * Never reflect arbitrary upstream MIME types (such as text/html or image/svg+xml)
 * on the platform's own origin.
 */
const ALLOWED_VIDEO_MIME_TYPES: Record<string, string> = {
  'video/mp4': 'video/mp4',
  'video/webm': 'video/webm',
  'video/ogg': 'video/ogg',
  'video/quicktime': 'video/quicktime',
  'video/x-matroska': 'video/x-matroska',
  'video/mp2t': 'video/mp2t',
  'application/octet-stream': 'video/mp4',
};

export function validateDriveVideoMimeType(rawMime?: string | null): string | null {
  if (!rawMime || typeof rawMime !== 'string') return null;
  const normalized = rawMime.split(';')[0].trim().toLowerCase();
  return ALLOWED_VIDEO_MIME_TYPES[normalized] ?? null;
}

export interface ServiceAccountCredentials {
  client_email: string;
  private_key: string;
  token_uri: string;
}

export interface DriveFileMetadata {
  id: string;
  mimeType: string;
  size: number;
}

export interface DriveMediaResponse {
  status: number;
  contentType: string;
  contentLength?: string;
  contentRange?: string;
  stream: Readable;
}

let cachedToken: { accessToken: string; expiresAtMs: number } | null = null;
let inFlightTokenPromise: Promise<string> | null = null;
const metadataCache = new Map<string, { meta: DriveFileMetadata; expiresAtMs: number }>();

export function clearDriveTokenCache() {
  cachedToken = null;
  inFlightTokenPromise = null;
}

export function clearDriveMetadataCache() {
  metadataCache.clear();
}

export function loadDriveServiceAccountCredentials(): ServiceAccountCredentials | null {
  const inlineJson = process.env.GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON?.trim();
  if (inlineJson) {
    try {
      const parsed = JSON.parse(inlineJson);
      if (parsed?.client_email && parsed?.private_key) {
        return {
          client_email: String(parsed.client_email),
          private_key: String(parsed.private_key).replace(/\\n/g, '\n'),
          // Phase 2.4.2 (LOW-3): Pin token_uri strictly to Google OAuth2 endpoint
          token_uri: OAUTH_TOKEN_URL,
        };
      }
    } catch {
      return null;
    }
  }

  const keyFilePath =
    process.env.GOOGLE_DRIVE_SERVICE_ACCOUNT_FILE?.trim() ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (keyFilePath && fs.existsSync(keyFilePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(keyFilePath, 'utf8'));
      if (parsed?.client_email && parsed?.private_key) {
        return {
          client_email: String(parsed.client_email),
          private_key: String(parsed.private_key).replace(/\\n/g, '\n'),
          token_uri: OAUTH_TOKEN_URL,
        };
      }
    } catch {
      return null;
    }
  }

  const email = process.env.GOOGLE_DRIVE_CLIENT_EMAIL?.trim();
  const key = process.env.GOOGLE_DRIVE_PRIVATE_KEY?.trim();
  if (email && key) {
    return {
      client_email: email,
      private_key: key.replace(/\\n/g, '\n'),
      token_uri: OAUTH_TOKEN_URL,
    };
  }

  return null;
}

export function isGoogleDriveApiConfigured(): boolean {
  return loadDriveServiceAccountCredentials() !== null;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function createSignedJwtAssertion(creds: ServiceAccountCredentials): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: creds.client_email,
      scope: DRIVE_READONLY_SCOPE,
      aud: OAUTH_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(creds.private_key));
  return `${signingInput}.${signature}`;
}

export async function getDriveAccessToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedToken && Date.now() < cachedToken.expiresAtMs - 60_000) {
    return cachedToken.accessToken;
  }

  // Phase 2.4.2 (LOW-3): Single-flight deduplication to avoid concurrent OAuth token storms
  if (!forceRefresh && inFlightTokenPromise) {
    return inFlightTokenPromise;
  }

  const creds = loadDriveServiceAccountCredentials();
  if (!creds) {
    const err: any = new Error('Google Drive API credentials are not configured');
    err.code = 'DRIVE_API_NOT_CONFIGURED';
    throw err;
  }

  const promise = (async () => {
    const assertion = createSignedJwtAssertion(creds);
    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
    try {
      const resp = await fetch(OAUTH_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: controller.signal,
      });
      if (!resp.ok) {
        const err: any = new Error('Google Drive OAuth token exchange failed');
        err.code = 'DRIVE_AUTH_FAILED';
        err.status = resp.status;
        throw err;
      }
      const data: any = await resp.json();
      if (!data?.access_token) {
        const err: any = new Error('Google Drive OAuth response missing access_token');
        err.code = 'DRIVE_AUTH_FAILED';
        throw err;
      }
      const expiresInSec = Number(data.expires_in) || 3600;
      cachedToken = {
        accessToken: String(data.access_token),
        expiresAtMs: Date.now() + expiresInSec * 1000,
      };
      return cachedToken.accessToken;
    } finally {
      clearTimeout(timer);
      inFlightTokenPromise = null;
    }
  })();

  inFlightTokenPromise = promise;
  return promise;
}

export async function fetchDriveFileMetadata(
  fileId: string,
  externalSignal?: AbortSignal
): Promise<DriveFileMetadata> {
  // Phase 2.4.2 (MEDIUM-4): Short-TTL metadata cache avoids redundant Drive API calls on every range chunk
  const cached = metadataCache.get(fileId);
  if (cached && Date.now() < cached.expiresAtMs) {
    return cached.meta;
  }

  const callOnce = async (forceRefresh: boolean) => {
    const token = await getDriveAccessToken(forceRefresh);
    const url = `${DRIVE_API_BASE}/${encodeURIComponent(fileId)}?fields=id,mimeType,size&supportsAllDrives=true`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
    try {
      return await fetch(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  };

  let resp = await callOnce(false);
  if (resp.status === 401) {
    resp = await callOnce(true);
  }

  if (resp.status === 404) {
    const err: any = new Error('Google Drive file not found');
    err.code = 'DRIVE_FILE_NOT_FOUND';
    err.status = 404;
    throw err;
  }
  if (resp.status === 403) {
    const err: any = new Error('Google Drive service account lacks read permission for this file');
    err.code = 'DRIVE_PERMISSION_DENIED';
    err.status = 403;
    throw err;
  }
  if (!resp.ok) {
    const err: any = new Error('Google Drive metadata request failed');
    err.code = 'DRIVE_UPSTREAM_ERROR';
    err.status = resp.status;
    throw err;
  }

  const meta: any = await resp.json();
  const safeMime = validateDriveVideoMimeType(meta?.mimeType);
  if (!safeMime) {
    const err: any = new Error('Google Drive file has an unsupported media type');
    err.code = 'DRIVE_UNSUPPORTED_MEDIA_TYPE';
    err.status = 415;
    throw err;
  }

  const size = Number(meta?.size);
  const result: DriveFileMetadata = {
    id: String(meta?.id || fileId),
    mimeType: safeMime,
    size: Number.isFinite(size) && size >= 0 ? size : 0,
  };

  if (metadataCache.size >= METADATA_CACHE_MAX_ENTRIES) {
    const oldestKey = metadataCache.keys().next().value;
    if (oldestKey) metadataCache.delete(oldestKey);
  }
  metadataCache.set(fileId, { meta: result, expiresAtMs: Date.now() + METADATA_CACHE_TTL_MS });
  return result;
}

export async function openDriveMediaStream(
  fileId: string,
  rangeHeader?: string,
  externalSignal?: AbortSignal
): Promise<DriveMediaResponse> {
  const callOnce = async (forceRefresh: boolean) => {
    const token = await getDriveAccessToken(forceRefresh);
    const url = `${DRIVE_API_BASE}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    if (rangeHeader) headers['Range'] = rangeHeader;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
    try {
      return await fetch(url, { method: 'GET', headers, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  };

  let resp = await callOnce(false);
  if (resp.status === 401) {
    resp = await callOnce(true);
  }

  if (resp.status === 416) {
    const err: any = new Error('Range Not Satisfiable');
    err.code = 'RANGE_NOT_SATISFIABLE';
    err.status = 416;
    err.contentRange = resp.headers.get('content-range') || undefined;
    throw err;
  }
  if (resp.status === 404) {
    const err: any = new Error('Google Drive file not found');
    err.code = 'DRIVE_FILE_NOT_FOUND';
    err.status = 404;
    throw err;
  }
  if (resp.status === 403) {
    const err: any = new Error('Google Drive service account lacks read permission for this file');
    err.code = 'DRIVE_PERMISSION_DENIED';
    err.status = 403;
    throw err;
  }
  if (!resp.ok || !resp.body) {
    const err: any = new Error('Google Drive media stream unavailable');
    err.code = 'DRIVE_UPSTREAM_ERROR';
    err.status = resp.status;
    throw err;
  }

  const safeContentType = validateDriveVideoMimeType(resp.headers.get('content-type'));
  if (!safeContentType) {
    try {
      await resp.body.cancel();
    } catch {
      // Ignore cancel error
    }
    const err: any = new Error('Google Drive upstream stream returned an unsupported media type');
    err.code = 'DRIVE_UNSUPPORTED_MEDIA_TYPE';
    err.status = 415;
    throw err;
  }

  const nodeStream = Readable.fromWeb(resp.body as any);
  return {
    status: resp.status,
    contentType: safeContentType,
    contentLength: resp.headers.get('content-length') || undefined,
    contentRange: resp.headers.get('content-range') || undefined,
    stream: nodeStream,
  };
}
