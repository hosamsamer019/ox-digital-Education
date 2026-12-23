export type VideoProviderType =
  | 'google-drive'
  | 'youtube'
  | 'local'
  | 'empty'
  | 'invalid'
  | 'unsupported';

export interface ClassifiedVideoSource {
  provider: VideoProviderType;
  videoId?: string;
  fileId?: string;
  localRelPath?: string;
  reason?: string;
}

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const DRIVE_ID_REGEX = /^[A-Za-z0-9_-]{10,128}$/;

export function classifyVideoSource(rawUrl?: string | null): ClassifiedVideoSource {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    return { provider: 'empty', reason: 'EMPTY_URL' };
  }

  const trimmed = rawUrl.trim();

  // 1. Platform-hosted local/private media paths
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('uploads/') ||
    trimmed.startsWith('local:')
  ) {
    const relPath = trimmed
      .replace(/^local:/i, '')
      .replace(/^\/?uploads\/+/i, '');
    if (
      !relPath ||
      relPath.includes('..') ||
      relPath.includes('\\') ||
      relPath.includes('\0') ||
      relPath.includes(':') ||
      relPath.startsWith('/') ||
      /%[0-9a-f]{2}/i.test(relPath)
    ) {
      return { provider: 'invalid', reason: 'INVALID_LOCAL_PATH' };
    }
    const segments = relPath.split('/').filter((s) => s.length > 0);
    if (
      segments.length === 0 ||
      segments.some((seg) => seg === '.' || seg === '..' || seg.startsWith('.') || /[.\s]$/.test(seg))
    ) {
      return { provider: 'invalid', reason: 'INVALID_LOCAL_PATH' };
    }
    return { provider: 'local', localRelPath: segments.join('/') };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { provider: 'invalid', reason: 'MALFORMED_URL' };
  }

  // Phase 2.4.2 (LOW-1): Require HTTPS, reject embedded credentials and explicit non-standard ports
  if (parsed.protocol !== 'https:') {
    return { provider: 'invalid', reason: 'UNSUPPORTED_PROTOCOL' };
  }
  if (parsed.username || parsed.password) {
    return { provider: 'invalid', reason: 'EMBEDDED_CREDENTIALS_NOT_ALLOWED' };
  }
  if (parsed.port) {
    return { provider: 'invalid', reason: 'UNSUPPORTED_PORT' };
  }

  const host = parsed.hostname.toLowerCase();

  // 2. Google Drive URLs (strict hostname & file ID validation, including multi-account /file/u/N/d/)
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    const filePathMatch = parsed.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)(?:\/|$)/);
    if (filePathMatch && DRIVE_ID_REGEX.test(filePathMatch[1])) {
      return { provider: 'google-drive', fileId: filePathMatch[1] };
    }
    if (parsed.pathname === '/open' || parsed.pathname === '/uc') {
      const idParam = parsed.searchParams.get('id') || '';
      if (DRIVE_ID_REGEX.test(idParam)) {
        return { provider: 'google-drive', fileId: idParam };
      }
    }
    return { provider: 'invalid', reason: 'INVALID_DRIVE_FILE_ID' };
  }

  // 3. YouTube URLs (strict hostname & 11-char video ID validation)
  if (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'www.youtube-nocookie.com' ||
    host === 'youtube-nocookie.com'
  ) {
    if (parsed.pathname === '/watch') {
      const v = parsed.searchParams.get('v') || '';
      if (YOUTUBE_ID_REGEX.test(v)) {
        return { provider: 'youtube', videoId: v };
      }
      return { provider: 'invalid', reason: 'INVALID_YOUTUBE_ID' };
    }
    const embedOrShorts = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]+)(?:\/|$)/);
    if (embedOrShorts) {
      if (YOUTUBE_ID_REGEX.test(embedOrShorts[1])) {
        return { provider: 'youtube', videoId: embedOrShorts[1] };
      }
      return { provider: 'invalid', reason: 'INVALID_YOUTUBE_ID' };
    }
    return { provider: 'invalid', reason: 'UNSUPPORTED_YOUTUBE_PATH' };
  }

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const seg = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
    if (YOUTUBE_ID_REGEX.test(seg)) {
      return { provider: 'youtube', videoId: seg };
    }
    return { provider: 'invalid', reason: 'INVALID_YOUTUBE_ID' };
  }

  return { provider: 'unsupported', reason: 'UNSUPPORTED_PROVIDER' };
}
