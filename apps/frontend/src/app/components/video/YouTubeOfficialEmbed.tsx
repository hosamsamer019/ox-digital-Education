import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, RotateCcw } from 'lucide-react';
import { courseService } from '../../services/course.service';

interface YouTubeOfficialEmbedProps {
  lessonId: string;
  videoId: string;
  title?: string;
  initialPositionSec?: number;
  disableDefaultProgress?: boolean;
  onProgressSave?: (currentTime: number, duration: number) => void;
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YT_ERROR_MESSAGES: Record<number, string> = {
  2: 'معرّف فيديو YouTube غير صالح.',
  5: 'تعذر تشغيل فيديو YouTube في مشغل HTML5 بالمتصفح.',
  100: 'هذا الفيديو غير متاح أو خاص أو تمت إزالته من YouTube.',
  101: 'مالك الفيديو قام بتعطيل التشغيل المضمّن (Embedding) لهذا الفيديو على YouTube.',
  150: 'مالك الفيديو قام بتعطيل التشغيل المضمّن (Embedding) لهذا الفيديو على YouTube.',
};

const YT_API_LOAD_TIMEOUT_MS = 15000;
let ytApiPromise: Promise<void> | null = null;

/**
 * Phase 2.4.2 (HIGH-2): Resilient YouTube IFrame API loader.
 * - Prevents duplicate concurrent script injections via `ytApiPromise`.
 * - On network/load failure or timeout, removes the failed `<script>` element
 *   and clears `ytApiPromise` so subsequent Retry attempts recover cleanly.
 */
function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve();
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve, reject) => {
    // Remove any stale failed script left behind when no active loader promise exists
    const existing = document.getElementById('youtube-iframe-api');
    if (existing) {
      existing.remove();
    }

    let settled = false;
    const script = document.createElement('script');
    script.id = 'youtube-iframe-api';
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;

    const cleanupTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      script.remove();
      ytApiPromise = null;
      reject(new Error('YT_API_LOAD_TIMEOUT'));
    }, YT_API_LOAD_TIMEOUT_MS);

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady();
      if (settled) return;
      settled = true;
      clearTimeout(cleanupTimer);
      resolve();
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(cleanupTimer);
      script.remove();
      ytApiPromise = null;
      reject(new Error('YT_API_LOAD_FAILED'));
    };

    document.head.appendChild(script);
  });

  return ytApiPromise;
}

export const YouTubeOfficialEmbed: React.FC<YouTubeOfficialEmbedProps> = ({
  lessonId,
  videoId,
  title = 'فيديو الدرس (YouTube)',
  initialPositionSec = 0,
  disableDefaultProgress = false,
  onProgressSave,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<any>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onProgressSaveRef = useRef(onProgressSave);
  onProgressSaveRef.current = onProgressSave;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const saveProgress = () => {
      const p = playerRef.current;
      if (!p || typeof p.getCurrentTime !== 'function' || typeof p.getDuration !== 'function') return;
      const cur = Number(p.getCurrentTime()) || 0;
      const dur = Number(p.getDuration()) || 0;
      if (dur <= 0) return;
      if (onProgressSaveRef.current) {
        onProgressSaveRef.current(cur, dur);
      } else if (!disableDefaultProgress) {
        const pct = Math.min(100, Math.max(0, Math.round((cur / dur) * 100)));
        courseService
          .updateVideoProgress(lessonId, {
            progress: pct,
            watched: pct >= 90,
            lastTimestamp: Math.floor(cur),
          })
          .catch(() => {});
      }
    };

    loadYouTubeIframeApi()
      .then(() => {
        if (cancelled || !hostRef.current || !window.YT?.Player) return;
        // Phase 2.4.2 (LOW-2): Mount YT.Player on an imperative child div so YouTube never
        // replaces a React-managed DOM node directly.
        hostRef.current.innerHTML = '';
        const mountNode = document.createElement('div');
        mountNode.className = 'w-full h-full';
        mountNode.setAttribute('aria-label', title);
        hostRef.current.appendChild(mountNode);

        playerRef.current = new window.YT.Player(mountNode, {
          videoId,
          host: 'https://www.youtube-nocookie.com',
          width: '100%',
          height: '100%',
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            start: initialPositionSec > 0 ? Math.floor(initialPositionSec) : undefined,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (!cancelled) setLoading(false);
            },
            onStateChange: (ev: any) => {
              const state = ev?.data;
              // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
              if (state === 1) {
                if (intervalRef.current) clearInterval(intervalRef.current);
                intervalRef.current = setInterval(saveProgress, 10000);
              } else if (state === 2 || state === 0) {
                if (intervalRef.current) {
                  clearInterval(intervalRef.current);
                  intervalRef.current = null;
                }
                saveProgress();
              }
            },
            onError: (ev: any) => {
              if (cancelled) return;
              const code = Number(ev?.data);
              setLoading(false);
              setError(
                YT_ERROR_MESSAGES[code] ||
                  'تعذر تشغيل فيديو YouTube داخل المنصة (قد يكون مقيداً من قِبل YouTube).'
              );
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setLoading(false);
          setError('تعذر تحميل مشغل YouTube الرسمي. يرجى التحقق من الاتصال بالإنترنت والمحاولة مرة أخرى.');
        }
      });

    return () => {
      cancelled = true;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      if (playerRef.current && typeof playerRef.current.destroy === 'function') {
        try {
          playerRef.current.destroy();
        } catch {
          // Ignore teardown errors
        }
        playerRef.current = null;
      }
      if (hostRef.current) {
        hostRef.current.innerHTML = '';
      }
    };
  }, [lessonId, videoId, title, initialPositionSec, disableDefaultProgress, reloadNonce]);

  return (
    <div
      dir="rtl"
      data-testid="youtube-official-player"
      data-youtube-id={videoId}
      className="relative w-full aspect-video bg-slate-950 rounded-xl overflow-hidden shadow-lg border border-slate-800"
    >
      <div ref={hostRef} className="w-full h-full" />

      {loading && !error && (
        <div
          data-testid="youtube-loading-indicator"
          className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 text-white gap-2 pointer-events-none z-10"
        >
          <Loader2 className="w-8 h-8 animate-spin text-[#9e1b1b]" />
          <span className="text-xs text-slate-200">جاري تجهيز مشغل YouTube الرسمي...</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          data-testid="youtube-error-state"
          className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/95 text-white p-6 text-center gap-3 z-20"
        >
          <AlertCircle className="w-10 h-10 text-red-400" />
          <p className="text-sm font-medium max-w-md text-slate-100">{error}</p>
          <button
            type="button"
            data-testid="youtube-retry-btn"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#9e1b1b] hover:bg-[#821515] text-white text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            إعادة المحاولة
          </button>
        </div>
      )}
    </div>
  );
};
