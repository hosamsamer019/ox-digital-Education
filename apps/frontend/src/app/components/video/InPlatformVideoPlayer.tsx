import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  PictureInPicture2,
  RotateCcw,
  Loader2,
  AlertCircle,
  Gauge,
} from 'lucide-react';
import { courseService } from '../../services/course.service';
import { classifyVideoSource, VideoProviderType } from '../../utils/videoProvider';
import { YouTubeOfficialEmbed } from './YouTubeOfficialEmbed';

export interface SubtitleTrack {
  src: string;
  label: string;
  srclang: string;
}

export interface InPlatformVideoPlayerProps {
  lessonId: string;
  sourceUrl?: string | null;
  videoProvider?: VideoProviderType | null;
  youtubeVideoId?: string | null;
  variant?: 'explanation' | 'homework';
  title?: string;
  initialPositionSec?: number;
  subtitleTracks?: SubtitleTrack[];
  onProgressSave?: (currentTime: number, duration: number) => void;
}

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export const InPlatformVideoPlayer: React.FC<InPlatformVideoPlayerProps> = ({
  lessonId,
  sourceUrl,
  videoProvider,
  youtubeVideoId,
  variant = 'explanation',
  title = 'فيديو الدرس',
  initialPositionSec = 0,
  subtitleTracks = [],
  onProgressSave,
}) => {
  // Phase 2.4.2 (MEDIUM-5): Prefer server-provided structured descriptors when present so raw Drive URLs are never needed
  const classified =
    videoProvider
      ? {
          provider: videoProvider,
          videoId: videoProvider === 'youtube' ? youtubeVideoId || undefined : undefined,
        }
      : sourceUrl
        ? classifyVideoSource(sourceUrl)
        : null;
  const isYouTube = classified?.provider === 'youtube' && Boolean(classified.videoId);
  const isInvalidOrUnsupported =
    classified?.provider === 'invalid' || classified?.provider === 'unsupported';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedRef = useRef<number>(0);
  const requestIdRef = useRef<number>(0);

  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);

  const pipSupported =
    typeof document !== 'undefined' &&
    Boolean((document as any).pictureInPictureEnabled);

  const fetchTicketAndStream = useCallback(async () => {
    // Phase 2.4.2 (MEDIUM-2): Sequence guard prevents stale ticket responses from overwriting newer lesson/variant state
    const seq = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    setStreamUrl(null);
    setIsPlaying(false);
    setBuffering(false);
    setCurrentTime(0);
    setDuration(0);
    lastSavedRef.current = 0;

    try {
      const res = await courseService.getVideoTicket(lessonId);
      if (seq !== requestIdRef.current) return;
      const ticket = res?.data?.ticket;
      if (!ticket) {
        setError('تعذر إصدار تصريح تشغيل الفيديو. يرجى المحاولة مرة أخرى.');
        return;
      }
      const queryVariant = variant === 'homework' ? '&variant=homework' : '';
      setStreamUrl(
        `/api/courses/lessons/${encodeURIComponent(lessonId)}/stream?token=${encodeURIComponent(ticket)}${queryVariant}`
      );
    } catch (err: any) {
      if (seq !== requestIdRef.current) return;
      const msg =
        err?.response?.data?.message ||
        'تعذر تجهيز بث الفيديو داخل المنصة. يرجى التحقق من صلاحية الوصول والمحاولة مرة أخرى.';
      setError(msg);
    } finally {
      if (seq === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [lessonId, variant]);

  useEffect(() => {
    if (isYouTube || isInvalidOrUnsupported) {
      requestIdRef.current++;
      setStreamUrl(null);
      setLoading(false);
      return;
    }
    fetchTicketAndStream();
    return () => {
      requestIdRef.current++;
    };
  }, [fetchTicketAndStream, isYouTube, isInvalidOrUnsupported]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const scheduleHideControls = useCallback(() => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (isPlaying) {
      hideTimerRef.current = setTimeout(() => {
        setShowControls(false);
        setShowSpeedMenu(false);
      }, 3000);
    }
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  const persistProgress = useCallback(
    (force = false) => {
      const v = videoRef.current;
      if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
      const now = Date.now();
      if (!force && now - lastSavedRef.current < 10000) return;
      lastSavedRef.current = now;
      if (onProgressSave) {
        onProgressSave(v.currentTime, v.duration);
      } else if (variant === 'explanation') {
        // Phase 2.4.2 (MEDIUM-1): Only explanation video updates main lesson VideoProgress
        const pct = Math.min(100, Math.max(0, Math.round((v.currentTime / v.duration) * 100)));
        courseService
          .updateVideoProgress(lessonId, {
            progress: pct,
            watched: pct >= 90,
            lastTimestamp: Math.floor(v.currentTime),
          })
          .catch(() => {
            // Non-blocking progress save
          });
      }
    },
    [lessonId, variant, onProgressSave]
  );

  const togglePlay = useCallback(async () => {
    const v = videoRef.current;
    if (!v || error) return;
    if (v.paused) {
      try {
        await v.play();
      } catch {
        setError('تعذر بدء التشغيل التلقائي. يرجى الضغط على زر التشغيل مرة أخرى.');
      }
    } else {
      v.pause();
    }
  }, [error]);

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = videoRef.current;
    const nextTime = Number(e.target.value);
    if (v && Number.isFinite(nextTime)) {
      v.currentTime = nextTime;
      setCurrentTime(nextTime);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = videoRef.current;
    const nextVol = Number(e.target.value);
    setVolume(nextVol);
    setIsMuted(nextVol === 0);
    if (v) {
      v.volume = nextVol;
      v.muted = nextVol === 0;
    }
  };

  const toggleMute = () => {
    const v = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (v) v.muted = nextMuted;
  };

  const handleSpeedSelect = (speed: number) => {
    setPlaybackRate(speed);
    setShowSpeedMenu(false);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const togglePiP = async () => {
    const v = videoRef.current as any;
    if (!v || !pipSupported) return;
    try {
      if ((document as any).pictureInPictureElement) {
        await (document as any).exitPictureInPicture();
      } else if (v.requestPictureInPicture) {
        await v.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP denial
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const v = videoRef.current;
    if (!v) return;
    if (e.key === ' ' || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      v.currentTime = Math.min(duration || v.duration || 0, v.currentTime + 5);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      v.currentTime = Math.max(0, v.currentTime - 5);
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      toggleMute();
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFullscreen();
    }
  };

  if (isYouTube && classified?.videoId) {
    return (
      <YouTubeOfficialEmbed
        lessonId={lessonId}
        videoId={classified.videoId}
        title={title}
        initialPositionSec={initialPositionSec}
        disableDefaultProgress={variant === 'homework'}
        onProgressSave={onProgressSave}
      />
    );
  }

  if (isInvalidOrUnsupported) {
    return (
      <div
        role="alert"
        dir="rtl"
        data-testid="player-unsupported-source"
        className="w-full aspect-video bg-slate-950 rounded-xl border border-slate-800 flex flex-col items-center justify-center p-6 text-center text-white gap-3"
      >
        <AlertCircle className="w-10 h-10 text-amber-400" />
        <p className="text-sm font-medium max-w-md text-slate-100">
          مصدر الفيديو غير مدعوم أو غير صالح للتشغيل داخل المنصة.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseMove={scheduleHideControls}
      onMouseLeave={() => isPlaying && setShowControls(false)}
      dir="rtl"
      data-testid={`in-platform-player-${variant}`}
      className="relative w-full aspect-video bg-slate-950 rounded-xl overflow-hidden shadow-lg border border-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9e1b1b] select-none"
    >
      {/* Native In-Platform HTML5 Video Element (ZERO external iframes) */}
      {streamUrl && !error && (
        <video
          ref={videoRef}
          src={streamUrl}
          playsInline
          preload="metadata"
          controlsList="nodownload"
          onContextMenu={(e) => e.preventDefault()}
          aria-label={title}
          data-testid={`native-video-${variant}`}
          className="w-full h-full object-contain bg-black cursor-pointer"
          onClick={togglePlay}
          onLoadStart={() => setBuffering(true)}
          onLoadedMetadata={() => {
            const v = videoRef.current;
            if (!v) return;
            setDuration(v.duration || 0);
            if (initialPositionSec > 0 && initialPositionSec < (v.duration || 0)) {
              v.currentTime = initialPositionSec;
              setCurrentTime(initialPositionSec);
            }
            v.playbackRate = playbackRate;
            setBuffering(false);
          }}
          onCanPlay={() => setBuffering(false)}
          onWaiting={() => setBuffering(true)}
          onPlaying={() => {
            setIsPlaying(true);
            setBuffering(false);
            scheduleHideControls();
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => {
            setIsPlaying(false);
            setShowControls(true);
            persistProgress(true);
          }}
          onTimeUpdate={() => {
            if (videoRef.current) {
              setCurrentTime(videoRef.current.currentTime);
              persistProgress(false);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
            setShowControls(true);
            persistProgress(true);
          }}
          onError={() => {
            setIsPlaying(false);
            setBuffering(false);
            setError('تعذر تشغيل بث الفيديو من الخادم. يرجى المحاولة مرة أخرى لاحقاً.');
          }}
        >
          {subtitleTracks.map((track) => (
            <track
              key={`${track.srclang}-${track.src}`}
              kind="subtitles"
              src={track.src}
              srcLang={track.srclang}
              label={track.label}
            />
          ))}
        </video>
      )}

      {/* Loading / Buffering Overlay */}
      {(loading || buffering) && !error && (
        <div
          data-testid="player-loading-indicator"
          className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/70 text-white gap-2 pointer-events-none z-20"
        >
          <Loader2 className="w-9 h-9 animate-spin text-[#9e1b1b]" />
          <span className="text-xs text-slate-200">
            {loading ? 'جاري تجهيز البث الآمن...' : 'جاري تحميل الفيديو...'}
          </span>
        </div>
      )}

      {/* Error State Overlay with Retry (preserves lesson page & navigation) */}
      {error && (
        <div
          role="alert"
          data-testid="player-error-state"
          className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/95 text-white p-6 text-center gap-3 z-30"
        >
          <AlertCircle className="w-10 h-10 text-red-400" />
          <p className="text-sm font-medium max-w-md text-slate-100">{error}</p>
          <button
            type="button"
            data-testid="player-retry-btn"
            onClick={fetchTicketAndStream}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#9e1b1b] hover:bg-[#821515] text-white text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Center Play Button when paused */}
      {!loading && !buffering && !error && !isPlaying && streamUrl && (
        <button
          type="button"
          aria-label="تشغيل الفيديو"
          onClick={togglePlay}
          className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-[#9e1b1b]/90 hover:bg-[#9e1b1b] text-white flex items-center justify-center shadow-2xl transition transform hover:scale-105 z-20 cursor-pointer"
        >
          <Play className="w-7 h-7 fill-white" />
        </button>
      )}

      {/* Modern Controls Bar (LTR media timeline for natural left-to-right seek progression) */}
      {!error && streamUrl && (
        <div
          dir="ltr"
          className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-3 pt-6 pb-2.5 transition-opacity duration-200 z-20 ${
            showControls || !isPlaying ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {/* Seek Bar */}
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[11px] font-mono text-slate-200 min-w-[42px]" data-testid="player-current-time">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              aria-label="شريط التقديم والترجيع"
              data-testid="player-seek-bar"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(currentTime, duration || 0)}
              onChange={handleSeek}
              className="flex-1 h-1.5 accent-[#9e1b1b] cursor-pointer"
            />
            <span className="text-[11px] font-mono text-slate-300 min-w-[42px] text-right" data-testid="player-duration">
              {formatTime(duration)}
            </span>
          </div>

          {/* Control Buttons */}
          <div className="flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                data-testid="player-play-toggle"
                onClick={togglePlay}
                className="p-1.5 rounded-lg hover:bg-white/15 transition cursor-pointer"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>

              <button
                type="button"
                aria-label={isMuted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
                data-testid="player-mute-toggle"
                onClick={toggleMute}
                className="p-1.5 rounded-lg hover:bg-white/15 transition cursor-pointer"
              >
                {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <input
                type="range"
                aria-label="مستوى الصوت"
                data-testid="player-volume-slider"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-16 sm:w-20 h-1 accent-white cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-1.5 relative">
              {/* Playback Speed Selector */}
              <div className="relative">
                <button
                  type="button"
                  aria-label="سرعة التشغيل"
                  data-testid="player-speed-btn"
                  onClick={() => setShowSpeedMenu((s) => !s)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/15 text-xs font-mono transition cursor-pointer"
                >
                  <Gauge className="w-3.5 h-3.5" />
                  <span>{playbackRate}x</span>
                </button>
                {showSpeedMenu && (
                  <div
                    data-testid="player-speed-menu"
                    className="absolute bottom-full right-0 mb-2 bg-slate-900 border border-slate-700 rounded-lg shadow-xl py-1 min-w-[76px] z-30"
                  >
                    {PLAYBACK_SPEEDS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        data-testid={`player-speed-opt-${spd}`}
                        onClick={() => handleSpeedSelect(spd)}
                        className={`block w-full text-left px-3 py-1 text-xs font-mono hover:bg-white/10 cursor-pointer ${
                          playbackRate === spd ? 'text-red-400 font-bold' : 'text-slate-200'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {pipSupported && (
                <button
                  type="button"
                  aria-label="صورة داخل صورة"
                  data-testid="player-pip-btn"
                  onClick={togglePiP}
                  className="p-1.5 rounded-lg hover:bg-white/15 transition cursor-pointer"
                >
                  <PictureInPicture2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                aria-label={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
                data-testid="player-fullscreen-btn"
                onClick={toggleFullscreen}
                className="p-1.5 rounded-lg hover:bg-white/15 transition cursor-pointer"
              >
                {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
