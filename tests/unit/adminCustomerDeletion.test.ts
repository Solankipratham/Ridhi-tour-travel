// ---------------------------------------------------------------------------
// Admin permanent customer deletion client.
// The browser must call the admin-only Edge Function with the caller's JWT;
// it must never attempt to delete auth.users directly or expose a service key.
// ---------------------------------------------------------------------------
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: mocks.getSession } },
}));

import { permanentlyDeleteCustomer } from '@/lib/admin';

describe('permanentlyDeleteCustomer', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.getSession.mockResolvedValue({
      data: { session: { access_token: 'admin-access-token' } },
      error: null,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the target user id with the admin bearer token', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });

    await expect(permanentlyDeleteCustomer('user-1')).resolves.toEqual({ ok: true, error: null });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/functions/v1/admin-delete-customer');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ userId: 'user-1' }));
    expect(init.headers).toEqual(
      expect.objectContaining({
        Authorization: 'Bearer admin-access-token',
        'Content-Type': 'application/json',
      }),
    );
  });

  it('surfaces the server error message and code', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: 'Protected account', code: 'protected_account' }),
    });

    await expect(permanentlyDeleteCustomer('user-2')).resolves.toEqual({
      ok: false,
      error: 'Protected account',
      code: 'protected_account',
    });
  });

  it('refuses to call the function without a session', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });

    await expect(permanentlyDeleteCustomer('user-3')).resolves.toEqual({
      ok: false,
      error: 'Session expired — sign in again.',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns a friendly message when the network fails', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));

    await expect(permanentlyDeleteCustomer('user-4')).resolves.toEqual({
      ok: false,
      error: 'Unable to reach the server. Check your connection and try again.',
    });
  });
});
