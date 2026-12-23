import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import React from 'react';

const mockGetVideoTicket = vi.fn();
const mockUpdateVideoProgress = vi.fn();

vi.mock('../services/course.service', () => ({
  courseService: {
    getVideoTicket: (...args: any[]) => mockGetVideoTicket(...args),
    updateVideoProgress: (...args: any[]) => mockUpdateVideoProgress(...args),
  },
}));

import { classifyVideoSource } from '../utils/videoProvider';
import { InPlatformVideoPlayer } from '../components/video/InPlatformVideoPlayer';

describe('Phase 2.4.2 — Frontend Security & Lifecycle Remediation', () => {
  const mockDestroy = vi.fn();
  let lastYtConfig: any = null;

  beforeEach(() => {
    vi.clearAllMocks();
    lastYtConfig = null;
    mockUpdateVideoProgress.mockResolvedValue({ data: { ok: true } });
    document.getElementById('youtube-iframe-api')?.remove();
    delete (window as any).YT;
    delete (window as any).onYouTubeIframeAPIReady;
  });

  afterEach(() => {
    document.getElementById('youtube-iframe-api')?.remove();
    delete (window as any).YT;
    delete (window as any).onYouTubeIframeAPIReady;
  });

  it('HIGH-2: removes failed YouTube API script on initial error and recovers cleanly on Retry (and repeated retry/unmount)', async () => {
    const { unmount } = render(
      <InPlatformVideoPlayer
        lessonId="lesson-yt-retry"
        sourceUrl="https://www.youtube.com/watch?v=M7lc1UVf-VE"
        title="اختبار إعادة المحاولة"
      />
    );

    // 1. Initial script tag injected
    const firstScript = await waitFor(() => {
      const el = document.getElementById('youtube-iframe-api') as HTMLScriptElement | null;
      expect(el).toBeTruthy();
      return el!;
    });

    // Simulate network failure on first load
    firstScript.onerror?.(new Event('error') as any);

    // Stale script MUST be removed from document.head and error state shown
    await waitFor(() => expect(screen.getByTestId('youtube-error-state')).toBeTruthy());
    expect(document.getElementById('youtube-iframe-api')).toBeNull();

    // 2. Click Retry -> a fresh script tag MUST be injected
    fireEvent.click(screen.getByTestId('youtube-retry-btn'));

    const secondScript = await waitFor(() => {
      const el = document.getElementById('youtube-iframe-api') as HTMLScriptElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    expect(secondScript).not.toBe(firstScript);

    // Simulate YouTube API ready on retry
    (window as any).YT = {
      Player: vi.fn(function (_el: any, config: any) {
        lastYtConfig = config;
        return {
          destroy: mockDestroy,
          getCurrentTime: () => 40,
          getDuration: () => 100,
        };
      }),
    };
    window.onYouTubeIframeAPIReady?.();

    await waitFor(() => expect(lastYtConfig?.videoId).toBe('M7lc1UVf-VE'));
    expect(lastYtConfig?.host).toBe('https://www.youtube-nocookie.com');

    unmount();
    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });

  it('MEDIUM-1: homework YouTube video does NOT overwrite explanation VideoProgress', async () => {
    (window as any).YT = {
      Player: vi.fn(function (_el: any, config: any) {
        lastYtConfig = config;
        return {
          destroy: mockDestroy,
          getCurrentTime: () => 95,
          getDuration: () => 100,
        };
      }),
    };

    render(
      <InPlatformVideoPlayer
        lessonId="lesson-hw-1"
        videoProvider="youtube"
        youtubeVideoId="M7lc1UVf-VE"
        variant="homework"
        title="حل الواجب"
      />
    );

    await waitFor(() => expect(lastYtConfig?.videoId).toBe('M7lc1UVf-VE'));
    // Trigger PAUSED (2) and ENDED (0)
    lastYtConfig.events.onStateChange({ data: 2 });
    lastYtConfig.events.onStateChange({ data: 0 });
    expect(mockUpdateVideoProgress).not.toHaveBeenCalled();
  });

  it('MEDIUM-2: ignores stale/racing getVideoTicket response when lessonId changes', async () => {
    let resolveFirst!: (val: any) => void;
    let resolveSecond!: (val: any) => void;

    mockGetVideoTicket
      .mockImplementationOnce(() => new Promise((r) => { resolveFirst = r; }))
      .mockImplementationOnce(() => new Promise((r) => { resolveSecond = r; }));

    const { rerender } = render(
      <InPlatformVideoPlayer
        lessonId="lesson-A"
        videoProvider="google-drive"
        variant="explanation"
      />
    );

    // Switch to lesson-B before lesson-A ticket resolves
    rerender(
      <InPlatformVideoPlayer
        lessonId="lesson-B"
        videoProvider="google-drive"
        variant="explanation"
      />
    );

    // Resolve lesson-B first, then stale lesson-A last
    resolveSecond({ data: { ticket: 'ticket-B' } });
    await waitFor(() => expect(screen.getByTestId('native-video-explanation')).toBeTruthy());

    resolveFirst({ data: { ticket: 'ticket-A-STALE' } });
    await new Promise((r) => setTimeout(r, 30));

    const video = screen.getByTestId('native-video-explanation') as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/api/courses/lessons/lesson-B/stream?token=ticket-B');
  });

  it('MEDIUM-5 & LOW-1: supports structured descriptors without raw Drive URL and rejects credentials/ports/http', () => {
    expect(classifyVideoSource('https://user:pass@www.youtube.com/watch?v=M7lc1UVf-VE').provider).toBe('invalid');
    expect(classifyVideoSource('https://drive.google.com:8443/file/d/1BxiMVs0XRA5nFMdKvBd/view').provider).toBe('invalid');
    expect(classifyVideoSource('http://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBd/view').provider).toBe('invalid');
    expect(classifyVideoSource('https://drive.google.com/file/u/0/d/1BxiMVs0XRA5nFMdKvBd/view')).toEqual({
      provider: 'google-drive',
      fileId: '1BxiMVs0XRA5nFMdKvBd',
    });
  });
});
