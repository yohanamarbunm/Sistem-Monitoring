import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getActiveAccount } from '@/lib/active-account';
import { sanitizeReturnTo } from '@/lib/authReturnTo';

function accountClient(status: string | null, profileError: { message: string } | null = null) {
  const signOut = vi.fn().mockResolvedValue({ error: null });
  const single = vi.fn().mockResolvedValue({ data: status ? { status } : null, error: profileError });
  const eq = vi.fn(() => ({ single }));
  const select = vi.fn(() => ({ eq }));
  return {
    auth: { getUser: vi.fn<() => Promise<{ data: { user: { id: string } | null }; error: null }>>().mockResolvedValue({ data: { user: { id: 'confirmed-user' } }, error: null }), signOut },
    from: vi.fn(() => ({ select })),
    eq,
  };
}

describe('Migrated sign-in completion', () => {
  beforeEach(() => window.history.replaceState({}, '', '/login'));
  it('accepts the authenticated user only when their profile is Active', async () => {
    const client = accountClient('Active');
    expect(await getActiveAccount(client)).toEqual({ id: 'confirmed-user' });
    expect(client.eq).toHaveBeenCalledWith('id', 'confirmed-user');
    expect(client.auth.signOut).not.toHaveBeenCalled();
  });
  it('signs out an Inactive account instead of returning it for a redirect', async () => {
    const client = accountClient('Inactive');
    await expect(getActiveAccount(client)).rejects.toThrow('inactive');
    expect(client.auth.signOut).toHaveBeenCalledOnce();
  });
  it('does not redirect when the profile cannot be verified', async () => {
    const client = accountClient(null, { message: 'network unavailable' });
    await expect(getActiveAccount(client)).rejects.toThrow('Unable to verify');
    expect(client.auth.signOut).not.toHaveBeenCalled();
  });
  it('leaves a signed-out visitor on the sign-in page without reading a profile', async () => {
    const client = accountClient('Active');
    client.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect(await getActiveAccount(client)).toBeNull();
    expect(client.from).not.toHaveBeenCalled();
  });
  it('rejects a stored destination that normalizes to an external host', () => {
    expect(sanitizeReturnTo('/.//evil.example')).toBe('/');
    expect(sanitizeReturnTo('https://evil.example/news-monitoring')).toBe('/');
  });
  it('prevents a stored sign-in destination from causing a login loop', () => {
    expect(sanitizeReturnTo('/login?returnTo=%2Fdashboard')).toBe('/');
    expect(sanitizeReturnTo('/auth')).toBe('/');
  });
  it('keeps a monitoring tab while removing source bootstrap credentials', () => {
    expect(sanitizeReturnTo('/news-monitoring?tab=tone&access_token=untrusted&app_id=old')).toBe('/news-monitoring?tab=tone');
  });
});