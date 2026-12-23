import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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

describe('Phase 2.4 — Unified Google Drive & YouTube In-Platform Player', () => {
  const mockDestroy = vi.fn();
  let lastYtConfig: any = null;

  beforeEach(() => {
    vi.clearAllMocks();
    lastYtConfig = null;
    mockUpdateVideoProgress.mockResolvedValue({ data: { ok: true } });
    (window as any).YT = {
      Player: vi.fn(function (_el: any, config: any) {
        lastYtConfig = config;
        return {
          destroy: mockDestroy,
          getCurrentTime: () => 25,
          getDuration: () => 100,
        };
      }),
    };
  });

  afterEach(() => {
    delete (window as any).YT;
  });

  it('classifies YouTube watch/short/embed, Drive, and invalid URLs accurately', () => {
    expect(classifyVideoSource('https://www.youtube.com/watch?v=abcdefghijk')).toEqual({ provider: 'youtube', videoId: 'abcdefghijk' });
    expect(classifyVideoSource('https://youtu.be/abcdefghijk')).toEqual({ provider: 'youtube', videoId: 'abcdefghijk' });
    expect(classifyVideoSource('https://www.youtube.com/embed/abcdefghijk')).toEqual({ provider: 'youtube', videoId: 'abcdefghijk' });
    expect(classifyVideoSource('https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBd/view')).toEqual({ provider: 'google-drive', fileId: '1BxiMVs0XRA5nFMdKvBd' });
    expect(classifyVideoSource('https://youtu.be/bad').provider).toBe('invalid');
    expect(classifyVideoSource('https://vimeo.com/123456').provider).toBe('unsupported');
  });

  it('renders official YouTube IFrame Player API for YouTube URLs, handles embedding-disabled error 101/150, and destroys on unmount', async () => {
    const { container, unmount } = render(
      <InPlatformVideoPlayer
        lessonId="lesson-yt-1"
        sourceUrl="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
        title="درس يوتيوب"
      />
    );

    await waitFor(() => expect(lastYtConfig?.videoId).toBe('dQw4w9WgXcQ'));
    expect(screen.getByTestId('youtube-official-player')).toBeTruthy();
    expect(lastYtConfig?.host).toBe('https://www.youtube-nocookie.com');
    expect(mockGetVideoTicket).not.toHaveBeenCalled();
    expect(container.innerHTML).not.toContain('drive.google.com');
    expect(container.innerHTML).not.toContain('target="_blank"');

    // Simulate YouTube error 150 (embedding disabled by owner)
    lastYtConfig.events.onError({ data: 150 });
    await waitFor(() => expect(screen.getByTestId('youtube-error-state')).toBeTruthy());
    expect(screen.getByText(/تعطيل التشغيل المضمّن/)).toBeTruthy();

    unmount();
    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });

  it('routes Google Drive URLs through authenticated /stream HTML5 video (ZERO Drive iframe)', async () => {
    mockGetVideoTicket.mockResolvedValueOnce({ data: { ticket: 'drive-ticket-777' } });

    const { container } = render(
      <InPlatformVideoPlayer
        lessonId="lesson-drv-1"
        sourceUrl="https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBd/view"
        title="درس درايف"
      />
    );

    await waitFor(() => expect(screen.getByTestId('native-video-explanation')).toBeTruthy());
    const video = screen.getByTestId('native-video-explanation') as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/api/courses/lessons/lesson-drv-1/stream?token=drive-ticket-777');
    expect(container.innerHTML).not.toContain('<iframe');
    expect(container.innerHTML).not.toContain('drive.google.com');
  });

  it('displays clear Arabic unsupported-source state for malformed/unsupported URLs with zero external links', () => {
    const { container } = render(
      <InPlatformVideoPlayer
        lessonId="lesson-bad-1"
        sourceUrl="https://unsupported.example.com/video/123"
        title="مصدر غير مدعوم"
      />
    );
    expect(screen.getByTestId('player-unsupported-source')).toBeTruthy();
    expect(container.innerHTML).not.toContain('<a ');
    expect(container.innerHTML).not.toContain('<iframe');
  });
});
