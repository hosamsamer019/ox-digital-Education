import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';

const mockUserApiGet = vi.fn();

vi.mock('../services/api', () => ({
  userApi: {
    get: (...args: any[]) => mockUserApiGet(...args),
  },
}));

import { AuthenticatedAvatar, resetFailedAvatarCache } from '../components/shared/AuthenticatedAvatar';

describe('Phase 2.2 — AuthenticatedAvatar Component', () => {
  const createObjectURLSpy = vi.fn();
  const revokeObjectURLSpy = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    resetFailedAvatarCache();
    localStorage.setItem('token', 'valid-test-jwt');
    createObjectURLSpy.mockReturnValue('blob:http://127.0.0.1:5173/mock-avatar-1');
    (globalThis.URL as any).createObjectURL = createObjectURLSpy;
    (globalThis.URL as any).revokeObjectURL = revokeObjectURLSpy;
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('fetches protected /api/users/avatars/... via authenticated userApi as blob and revokes object URL on unmount', async () => {
    const fakeBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    mockUserApiGet.mockResolvedValueOnce({ data: fakeBlob });

    const { unmount } = render(
      <AuthenticatedAvatar
        src="/api/users/avatars/avatar_u1_73b33320-8cba-4b3c-9f8d-390fc3543529.png"
        alt="Test User"
        fallback={<div data-testid="avatar-fallback">TU</div>}
      />
    );

    await waitFor(() => {
      const img = screen.getByRole('img', { name: 'Test User' }) as HTMLImageElement;
      expect(img.src).toBe('blob:http://127.0.0.1:5173/mock-avatar-1');
    });

    expect(mockUserApiGet).toHaveBeenCalledWith(
      '/avatars/avatar_u1_73b33320-8cba-4b3c-9f8d-390fc3543529.png',
      { responseType: 'blob' }
    );

    unmount();
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:http://127.0.0.1:5173/mock-avatar-1');
  });

  it('renders fallback on 401/403/404 and caches failure to prevent repeated fetches', async () => {
    mockUserApiGet.mockRejectedValueOnce({ response: { status: 403 } });

    const url = '/api/users/avatars/avatar_u2_73b33320-8cba-4b3c-9f8d-390fc3543529.png';
    const { rerender } = render(
      <AuthenticatedAvatar
        src={url}
        alt="Other User"
        fallback={<div data-testid="avatar-fallback">OU</div>}
      />
    );

    await waitFor(() => expect(screen.getByTestId('avatar-fallback')).toBeTruthy());
    expect(mockUserApiGet).toHaveBeenCalledTimes(1);

    // Re-rendering with same failed URL must NOT issue another network request
    rerender(
      <AuthenticatedAvatar
        src={url}
        alt="Other User"
        fallback={<div data-testid="avatar-fallback">OU</div>}
      />
    );
    expect(mockUserApiGet).toHaveBeenCalledTimes(1);
  });
});
