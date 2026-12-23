import React, { useEffect, useState } from 'react';
import { userApi } from '../../services/api';

interface AuthenticatedAvatarProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallback: React.ReactNode;
}

// Track URLs that returned 401/403/404 for the current token to prevent repeated failed fetches
let lastKnownToken: string | null = null;
const failedAvatarUrls = new Set<string>();

function isProtectedAvatarPath(url: string): boolean {
  return (
    url.startsWith('/api/users/avatars/') ||
    url.startsWith('/api/avatars/') ||
    url.startsWith('/api/storage/avatars/')
  );
}

function toUserApiRelativePath(url: string): string {
  if (url.startsWith('/api/users/')) {
    return url.slice('/api/users'.length);
  }
  if (url.startsWith('/api/')) {
    return url.slice('/api'.length);
  }
  return url;
}

export function resetFailedAvatarCache() {
  failedAvatarUrls.clear();
  lastKnownToken = null;
}

export const AuthenticatedAvatar: React.FC<AuthenticatedAvatarProps> = ({
  src,
  alt,
  className,
  fallback,
}) => {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);

    if (!src) {
      setResolvedUrl(null);
      return;
    }

    // Local preview data URLs or external non-protected URLs render directly
    if (src.startsWith('data:') || src.startsWith('blob:') || !isProtectedAvatarPath(src)) {
      setResolvedUrl(src);
      return;
    }

    const currentToken = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (currentToken !== lastKnownToken) {
      failedAvatarUrls.clear();
      lastKnownToken = currentToken;
    }

    if (!currentToken || failedAvatarUrls.has(src)) {
      setResolvedUrl(null);
      setFailed(true);
      return;
    }

    let cancelled = false;
    let createdObjectUrl: string | null = null;

    const loadAvatar = async () => {
      try {
        const relPath = toUserApiRelativePath(src);
        const res = await userApi.get(relPath, { responseType: 'blob' });
        if (cancelled) return;
        const blob = res.data as Blob;
        if (!blob || blob.size === 0) {
          failedAvatarUrls.add(src);
          setFailed(true);
          setResolvedUrl(null);
          return;
        }
        createdObjectUrl = URL.createObjectURL(blob);
        setResolvedUrl(createdObjectUrl);
      } catch {
        if (cancelled) return;
        failedAvatarUrls.add(src);
        setFailed(true);
        setResolvedUrl(null);
      }
    };

    loadAvatar();

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [src]);

  if (!resolvedUrl || failed) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      className={className}
      onError={() => {
        if (src && isProtectedAvatarPath(src)) {
          failedAvatarUrls.add(src);
        }
        setFailed(true);
      }}
    />
  );
};
