import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const mockGetVideoTicket = vi.fn();
const mockUpdateVideoProgress = vi.fn();

vi.mock('../services/course.service', () => ({
  courseService: {
    getVideoTicket: (...args: any[]) => mockGetVideoTicket(...args),
    updateVideoProgress: (...args: any[]) => mockUpdateVideoProgress(...args),
  },
}));

import { InPlatformVideoPlayer } from '../components/video/InPlatformVideoPlayer';

describe('Phase 2.3 — InPlatformVideoPlayer Modern UX & Security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateVideoProgress.mockResolvedValue({ data: { ok: true } });
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
    HTMLMediaElement.prototype.pause = vi.fn();
  });

  it('renders native HTML5 <video> with authenticated internal /stream URL and ZERO Google Drive iframes or external links', async () => {
    mockGetVideoTicket.mockResolvedValueOnce({ data: { ticket: 'scoped-ticket-123' } });

    const { container } = render(
      <InPlatformVideoPlayer lessonId="lesson-42" title="شرح الجبر" initialPositionSec={30} />
    );

    await waitFor(() => expect(screen.getByTestId('native-video-explanation')).toBeTruthy());
    const video = screen.getByTestId('native-video-explanation') as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/api/courses/lessons/lesson-42/stream?token=scoped-ticket-123');
    expect(container.innerHTML).not.toContain('<iframe');
    expect(container.innerHTML).not.toContain('drive.google.com');
    expect(container.innerHTML).not.toContain('target="_blank"');
  });

  it('supports play/pause, seeking, volume/mute, and playback speed (0.5x..2x)', async () => {
    mockGetVideoTicket.mockResolvedValueOnce({ data: { ticket: 'scoped-ticket-456' } });

    render(<InPlatformVideoPlayer lessonId="lesson-42" title="شرح الجبر" />);
    await waitFor(() => expect(screen.getByTestId('native-video-explanation')).toBeTruthy());
    const video = screen.getByTestId('native-video-explanation') as HTMLVideoElement;

    Object.defineProperty(video, 'duration', { value: 120, configurable: true });
    fireEvent.loadedMetadata(video);

    // Play
    fireEvent.click(screen.getByTestId('player-play-toggle'));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();

    // Seek
    fireEvent.change(screen.getByTestId('player-seek-bar'), { target: { value: '45' } });
    expect(video.currentTime).toBe(45);

    // Volume & Mute
    fireEvent.change(screen.getByTestId('player-volume-slider'), { target: { value: '0.5' } });
    expect(video.volume).toBe(0.5);
    fireEvent.click(screen.getByTestId('player-mute-toggle'));
    expect(video.muted).toBe(true);

    // Playback Speed
    fireEvent.click(screen.getByTestId('player-speed-btn'));
    fireEvent.click(screen.getByTestId('player-speed-opt-1.5'));
    expect(video.playbackRate).toBe(1.5);
  });

  it('shows clear Arabic error state on ticket/stream failure and recovers via Retry button', async () => {
    mockGetVideoTicket.mockRejectedValueOnce({ response: { data: { message: 'تعذر إصدار التصريح' } } });
    mockGetVideoTicket.mockResolvedValueOnce({ data: { ticket: 'recovered-ticket-999' } });

    render(<InPlatformVideoPlayer lessonId="lesson-42" variant="homework" title="حل الواجب" />);
    await waitFor(() => expect(screen.getByTestId('player-error-state')).toBeTruthy());
    expect(screen.getByText('تعذر إصدار التصريح')).toBeTruthy();

    fireEvent.click(screen.getByTestId('player-retry-btn'));
    await waitFor(() => expect(screen.getByTestId('native-video-homework')).toBeTruthy());
    const video = screen.getByTestId('native-video-homework') as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe(
      '/api/courses/lessons/lesson-42/stream?token=recovered-ticket-999&variant=homework'
    );
  });
});
