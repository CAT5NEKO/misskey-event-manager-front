import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@shared/storage';

const authMock = vi.hoisted(() => ({
  login: vi.fn(),
  activateAccount: vi.fn(),
  sessions: [] as Array<{
    userId: string;
    name: string;
    username: string;
    host: string;
    isAdmin: boolean;
    avatarUrl: string | null;
  }>,
  user: null as { id: string } | null,
  loading: false,
}));

vi.mock('@features/auth/hooks/useAuth', () => ({
  useAuth: () => authMock,
}));

vi.mock('@shared/hooks/useAppName', () => ({
  useAppName: () => 'miSchedule',
}));

import { LoginPage } from './LoginPage';

function session(userId: string, host: string) {
  return {
    userId,
    name: `name-${userId}`,
    username: `user-${userId}`,
    host,
    isAdmin: false,
    avatarUrl: null,
  };
}

function setKnownHosts(hosts: string[]) {
  localStorage.setItem(
    STORAGE_KEYS.KNOWN_HOSTS,
    JSON.stringify(hosts.map((host, index) => ({ host, lastUsedAt: index }))),
  );
}

function setHint(host: string, source: 'notification' | 'share' = 'notification') {
  sessionStorage.setItem(
    STORAGE_KEYS.LOGIN_HINT,
    JSON.stringify({ host, source, createdAt: Date.now() }),
  );
}

function renderLogin(entry = '/login?redirect=%2Fevents%2F1') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/events/:id" element={<div>event detail</div>} />
        <Route path="/" element={<div>home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

let locationStub: { href: string };

describe('LoginPage', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    authMock.login.mockReset();
    authMock.activateAccount.mockReset();
    authMock.sessions = [];
    authMock.user = null;
    authMock.loading = false;
    locationStub = { href: '' };
    Object.defineProperty(window, 'location', { configurable: true, value: locationStub });
  });

  afterEach(() => {
    cleanup();
  });

  it('shows known hosts as action chips but never shows an unknown link hint', async () => {
    setKnownHosts(['known.example']);
    setHint('google.com');
    renderLogin();

    expect(screen.getByRole('button', { name: 'known.example' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'google.com' })).toBeNull();
    expect(screen.getByLabelText('Misskeyサーバー')).toBeTruthy();
    await waitFor(() => expect(sessionStorage.getItem(STORAGE_KEYS.LOGIN_HINT)).toBeNull());
    expect(authMock.login).not.toHaveBeenCalled();
    expect(authMock.activateAccount).not.toHaveBeenCalled();
  });

  it('keeps manual login and stores the MiAuth session before navigating', async () => {
    setKnownHosts(['known.example']);
    authMock.login.mockResolvedValue({
      miauth_url: 'https://manual.example/miauth/session-1',
      session_id: 'session-1',
      csrf_token: 'csrf-1',
    });
    renderLogin();

    const input = screen.getByLabelText('Misskeyサーバー');
    fireEvent.change(input, { target: { value: 'manual.example' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => expect(authMock.login).toHaveBeenCalledWith('manual.example'));
    await waitFor(() => expect(locationStub.href).toBe('https://manual.example/miauth/session-1'));
    expect(localStorage.getItem(STORAGE_KEYS.MIAUTH_SESSION)).toBe('session-1');
    expect(localStorage.getItem(STORAGE_KEYS.MIAUTH_CSRF)).toBe('csrf-1');
    expect(localStorage.getItem(STORAGE_KEYS.MIAUTH_IS_ADD)).toBe('0');
    expect(localStorage.getItem(STORAGE_KEYS.MIAUTH_REDIRECT)).toBe('/events/1');
  });

  it('displays an error and keeps the manual form usable when login fails', async () => {
    authMock.login.mockRejectedValue(new Error('許可されていないインスタンスです'));
    renderLogin();

    const input = screen.getByLabelText('Misskeyサーバー');
    fireEvent.change(input, { target: { value: 'blocked.example' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => expect(screen.getByText('許可されていないインスタンスです')).toBeTruthy());
    expect((input as HTMLInputElement).value).toBe('blocked.example');
    expect(authMock.login).toHaveBeenCalledTimes(1);
  });

  it('auto activates a matching known account with a valid session and redirects', async () => {
    setKnownHosts(['a.example']);
    setHint('a.example');
    authMock.sessions = [session('u1', 'a.example')];
    authMock.activateAccount.mockResolvedValue(true);
    renderLogin();

    await waitFor(() => expect(authMock.activateAccount).toHaveBeenCalledWith(0));
    await waitFor(() => expect(screen.getByText('event detail')).toBeTruthy());
    expect(authMock.activateAccount).toHaveBeenCalledTimes(1);
    expect(authMock.login).not.toHaveBeenCalled();
  });

  it('shows an emphasized session-expired screen when the matching account cannot be activated', async () => {
    setKnownHosts(['a.example']);
    setHint('a.example');
    authMock.sessions = [session('u1', 'a.example')];
    authMock.activateAccount.mockResolvedValue(false);
    authMock.login.mockResolvedValue({
      miauth_url: 'https://a.example/miauth/session-2',
      session_id: 'session-2',
      csrf_token: 'csrf-2',
    });
    renderLogin();

    expect(
      await screen.findByText(
        'a.example のセッションの有効期限が切れました。もう一度サインインしてください。',
      ),
    ).toBeTruthy();
    expect(authMock.login).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Misskeyでログイン' }));
    await waitFor(() => expect(authMock.login).toHaveBeenCalledWith('a.example'));
  });

  it('does not auto sign in for an expired hint and starts MiAuth only after the user acts', async () => {
    setKnownHosts(['a.example']);
    setHint('a.example');
    authMock.login.mockResolvedValue({
      miauth_url: 'https://a.example/miauth/session-3',
      session_id: 'session-3',
      csrf_token: 'csrf-3',
    });
    renderLogin();

    expect(
      screen.getByText(
        'a.example のセッションの有効期限が切れました。もう一度サインインしてください。',
      ),
    ).toBeTruthy();
    expect(authMock.login).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Misskeyでログイン' }));
    await waitFor(() => expect(authMock.login).toHaveBeenCalledWith('a.example'));
    await waitFor(() => expect(locationStub.href).toBe('https://a.example/miauth/session-3'));
  });

  it('asks which account to use when multiple accounts exist on the matching host', async () => {
    setKnownHosts(['a.example']);
    setHint('a.example');
    authMock.sessions = [session('u1', 'a.example'), session('u2', 'a.example')];
    authMock.activateAccount.mockResolvedValue(true);
    renderLogin();

    expect(screen.getByText('name-u1')).toBeTruthy();
    expect(screen.getByText('name-u2')).toBeTruthy();
    expect(authMock.activateAccount).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /name-u2/ }));
    await waitFor(() => expect(authMock.activateAccount).toHaveBeenCalledWith(1));
    await waitFor(() => expect(screen.getByText('event detail')).toBeTruthy());
  });

  it('lets the user select among multiple known hosts when there is no matching hint', async () => {
    setKnownHosts(['a.example', 'b.example']);
    authMock.sessions = [session('u1', 'a.example')];
    authMock.activateAccount.mockResolvedValue(false);
    renderLogin();

    expect(screen.getByRole('button', { name: 'a.example' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'b.example' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'b.example' }));
    expect(
      screen.getByText(
        'b.example のセッションの有効期限が切れました。もう一度サインインしてください。',
      ),
    ).toBeTruthy();
    expect(authMock.login).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '別のアカウントを使う' }));
    expect((screen.getByLabelText('Misskeyサーバー') as HTMLInputElement).value).toBe('b.example');

    fireEvent.click(screen.getByRole('button', { name: 'a.example' }));
    await waitFor(() => expect(authMock.activateAccount).toHaveBeenCalledWith(0));
    expect(
      await screen.findByText(
        'a.example のセッションの有効期限が切れました。もう一度サインインしてください。',
      ),
    ).toBeTruthy();
  });

  it('matches a stored host without default ports against a hint with a default port', async () => {
    setKnownHosts(['example.com']);
    setHint('example.com:443');
    authMock.sessions = [session('u1', 'example.com')];
    authMock.activateAccount.mockResolvedValue(true);
    renderLogin();

    await waitFor(() => expect(authMock.activateAccount).toHaveBeenCalledWith(0));
    await waitFor(() => expect(screen.getByText('event detail')).toBeTruthy());
    expect(authMock.login).not.toHaveBeenCalled();
  });

  it('does not match a non-default port to a stored host without a port', async () => {
    setKnownHosts(['example.com']);
    setHint('example.com:8443');
    renderLogin();

    expect(screen.getByRole('button', { name: 'example.com' })).toBeTruthy();
    expect(authMock.activateAccount).not.toHaveBeenCalled();
    await waitFor(() => expect(sessionStorage.getItem(STORAGE_KEYS.LOGIN_HINT)).toBeNull());
  });

  it('does not auto switch accounts while another account is authenticated', async () => {
    setKnownHosts(['a.example', 'b.example']);
    setHint('b.example');
    authMock.user = { id: 'u-active' };
    authMock.sessions = [session('u-active', 'a.example'), session('u-b', 'b.example')];
    renderLogin();

    expect(screen.getByRole('button', { name: 'a.example' })).toBeTruthy();
    expect(authMock.activateAccount).not.toHaveBeenCalled();
    expect(authMock.login).not.toHaveBeenCalled();
  });

  it('starts the add-account flow for a known host instead of switching to it', async () => {
    setKnownHosts(['a.example']);
    authMock.sessions = [session('u1', 'a.example')];
    authMock.activateAccount.mockResolvedValue(true);
    authMock.login.mockResolvedValue({
      miauth_url: 'https://a.example/miauth/session-add',
      session_id: 'session-add',
      csrf_token: 'csrf-add',
    });
    renderLogin('/login?add=1');

    fireEvent.click(screen.getByRole('button', { name: 'a.example' }));
    expect(authMock.activateAccount).not.toHaveBeenCalled();
    expect(screen.getByText('このサーバーのMisskeyアカウントでサインインします。')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'アカウントを追加' }));
    await waitFor(() => expect(authMock.login).toHaveBeenCalledWith('a.example'));
    await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.MIAUTH_IS_ADD)).toBe('1'));
  });
});
