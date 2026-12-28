import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogProvider } from '@design-system/index';

const apiMock = vi.hoisted(() => vi.fn());
const authMock = vi.hoisted(() => ({
  user: {
    id: 'user-1',
    misskey_username: 'alice',
    misskey_host: 'misskey.example',
    name: 'Alice',
    avatar_url: null,
    is_admin: false,
    is_active: true,
    notify_on_event_day: false,
    last_login_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-17T00:00:00Z',
  },
  sessions: [] as Array<{
    userId: string;
    name: string;
    username: string;
    host: string;
    isAdmin: boolean;
    avatarUrl: string | null;
  }>,
  activeIndex: 0,
  switchAccount: vi.fn(),
  logout: vi.fn(),
  deleteAccount: vi.fn(),
  updateNotificationSettings: vi.fn(),
}));

vi.mock('@shared/api/client', () => {
  class ApiError extends Error {
    status: number;

    constructor(message: string, status: number) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
    }
  }
  return { api: apiMock, ApiError };
});

vi.mock('@features/auth/hooks/useAuth', () => ({
  useAuth: () => authMock,
}));

import { ApiError } from '@shared/api/client';
import { SettingsPage } from './SettingsPage';

interface ProfileState {
  bio: string;
  hide_past_events: boolean;
}

let profileState: ProfileState;
let misskeyBioResponse: () => Promise<{ bio: string }>;
let savedProfiles: ProfileState[];
let misskeyFetchCount: number;
let profileFetchCount: number;

function renderPage() {
  return render(
    <StrictMode>
      <MemoryRouter>
        <DialogProvider>
          <SettingsPage />
        </DialogProvider>
      </MemoryRouter>
    </StrictMode>,
  );
}

function misskeyButton() {
  return screen.getByRole('button', {
    name: 'Misskeyのプロフィールを反映',
  }) as HTMLButtonElement;
}

function buttonTitle() {
  return misskeyButton().parentElement?.getAttribute('title');
}

beforeEach(() => {
  apiMock.mockReset();
  profileState = { bio: '既存の自己紹介', hide_past_events: true };
  savedProfiles = [];
  misskeyFetchCount = 0;
  profileFetchCount = 0;
  misskeyBioResponse = async () => ({ bio: 'Misskeyの自己紹介\n😀' });
  authMock.user = {
    ...authMock.user,
    id: 'user-1',
    misskey_username: 'alice',
    misskey_host: 'misskey.example',
  };
  authMock.sessions = [];
  authMock.activeIndex = 0;
  apiMock.mockImplementation(async (path: string, options?: RequestInit) => {
    if (path === '/app/config') {
      return { allow_self_delete: false };
    }
    if (path === '/auth/me/profile' && options?.method === 'PUT') {
      const payload = JSON.parse(String(options.body)) as ProfileState;
      profileState = payload;
      savedProfiles.push(payload);
      return payload;
    }
    if (path === '/auth/me/profile') {
      profileFetchCount += 1;
      return { ...profileState };
    }
    if (path === '/auth/me/profile/misskey') {
      misskeyFetchCount += 1;
      return misskeyBioResponse();
    }
    throw new Error(`unexpected api call: ${path}`);
  });
});

afterEach(() => {
  cleanup();
});

describe('SettingsPage misskey profile import', () => {
  it('prefetches once under StrictMode and does not refetch on re-render', async () => {
    renderPage();

    await screen.findByDisplayValue('既存の自己紹介');
    await waitFor(() => expect(misskeyButton().disabled).toBe(false));
    expect(misskeyFetchCount).toBe(1);

    fireEvent.click(screen.getByRole('switch', { name: '過去のイベントを公開しない' }));
    await waitFor(() => expect(misskeyButton().disabled).toBe(false));
    expect(misskeyFetchCount).toBe(1);

    fireEvent.change(screen.getByLabelText('自己紹介文'), { target: { value: '手入力中' } });
    expect(misskeyButton().disabled).toBe(true);
    expect(misskeyFetchCount).toBe(1);
  });

  it('loads the misskey bio, reflects it into the textarea, and saves only on submit', async () => {
    let resolveBio: (value: { bio: string }) => void = () => {};
    misskeyBioResponse = () =>
      new Promise((resolve) => {
        resolveBio = resolve;
      });
    renderPage();

    await screen.findByDisplayValue('既存の自己紹介');
    expect(misskeyButton().disabled).toBe(true);
    expect(buttonTitle()).toBe('Misskeyのプロフィールを確認中...');
    expect(screen.getByText('Misskeyのプロフィールを確認中...')).toBeTruthy();
    expect(misskeyButton().getAttribute('aria-describedby')).toBe('misskey-profile-bio-hint');

    await act(async () => {
      resolveBio({ bio: 'Misskeyの自己紹介\n😀' });
    });
    await waitFor(() => expect(misskeyButton().disabled).toBe(false));
    expect(buttonTitle()).toBeNull();
    expect(
      screen.getByText('@alice@misskey.example の自己紹介文を入力欄に反映します'),
    ).toBeTruthy();

    fireEvent.click(misskeyButton());

    const textarea = screen.getByLabelText('自己紹介文') as HTMLTextAreaElement;
    expect(textarea.value).toBe('Misskeyの自己紹介\n😀');
    expect(
      screen.getByText('Misskeyのプロフィールを反映しました。内容を確認して保存してください'),
    ).toBeTruthy();
    expect(misskeyButton().disabled).toBe(true);
    expect(buttonTitle()).toBe('すでに反映済みです。内容を確認して保存してください');
    expect(savedProfiles).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'プロフィールを保存' }));
    await waitFor(() => expect(savedProfiles).toHaveLength(1));
    expect(savedProfiles[0]).toEqual({
      bio: 'Misskeyの自己紹介\n😀',
      hide_past_events: true,
    });
    expect(await screen.findByText('プロフィールを保存しました')).toBeTruthy();
    expect(misskeyButton().disabled).toBe(true);
    expect(buttonTitle()).toBe('すでに反映済みです。内容を確認して保存してください');
    expect(misskeyFetchCount).toBe(1);
  });

  it.each([
    ['empty', ''],
    ['whitespace only', '  \n '],
  ])('disables the button when the misskey bio is %s', async (_label, bio) => {
    misskeyBioResponse = async () => ({ bio });
    renderPage();

    await screen.findByDisplayValue('既存の自己紹介');
    await waitFor(() => expect(misskeyButton().disabled).toBe(true));
    expect(buttonTitle()).toBe('Misskeyのプロフィールに自己紹介文が設定されていません');
    expect(screen.getByText('Misskeyのプロフィールに自己紹介文が設定されていません')).toBeTruthy();
    fireEvent.click(misskeyButton());
    expect((screen.getByLabelText('自己紹介文') as HTMLTextAreaElement).value).toBe(
      '既存の自己紹介',
    );
  });

  it.each([
    [
      'auth failure',
      () => Promise.reject(new ApiError('Misskeyの認証が無効です。再度ログインしてください', 502)),
      'Misskeyの認証が無効です。再度ログインしてください',
    ],
    [
      'rate limit',
      () =>
        Promise.reject(
          new ApiError('取得リクエストが多すぎます。しばらく待ってから再度お試しください', 429),
        ),
      '取得リクエストが多すぎます。しばらく待ってから再度お試しください',
    ],
    [
      'network failure',
      () => Promise.reject(new Error('fetch failed')),
      'Misskeyのプロフィールを取得できませんでした',
    ],
  ])('shows the failure reason for %s', async (_label, response, message) => {
    misskeyBioResponse = response;
    renderPage();

    await screen.findByDisplayValue('既存の自己紹介');
    await waitFor(() => expect(buttonTitle()).toBe(message));
    expect(misskeyButton().disabled).toBe(true);
    expect(screen.getByText(message)).toBeTruthy();
  });

  it('disables the button after a manual edit and re-enables it when cleared', async () => {
    renderPage();

    const textarea = await screen.findByDisplayValue('既存の自己紹介');
    await waitFor(() => expect(misskeyButton().disabled).toBe(false));

    fireEvent.change(textarea, { target: { value: '手入力した自己紹介' } });
    expect(misskeyButton().disabled).toBe(true);
    expect(buttonTitle()).toBe('自己紹介文を編集したため、Misskeyのプロフィールは反映できません');

    fireEvent.change(textarea, { target: { value: '既存の自己紹介' } });
    expect(misskeyButton().disabled).toBe(true);
    expect(buttonTitle()).toBe('自己紹介文を編集したため、Misskeyのプロフィールは反映できません');
    fireEvent.click(misskeyButton());
    expect((textarea as HTMLTextAreaElement).value).toBe('既存の自己紹介');

    fireEvent.change(textarea, { target: { value: '   ' } });
    await waitFor(() => expect(misskeyButton().disabled).toBe(false));
    expect(buttonTitle()).toBeNull();
    fireEvent.click(misskeyButton());
    expect((textarea as HTMLTextAreaElement).value).toBe('Misskeyの自己紹介\n😀');
    expect(misskeyButton().disabled).toBe(true);
    expect(misskeyFetchCount).toBe(1);
  });

  it('allows reflecting again after clearing an applied bio without refetching', async () => {
    renderPage();

    const textarea = (await screen.findByDisplayValue('既存の自己紹介')) as HTMLTextAreaElement;
    await waitFor(() => expect(misskeyButton().disabled).toBe(false));
    fireEvent.click(misskeyButton());
    expect(textarea.value).toBe('Misskeyの自己紹介\n😀');
    expect(misskeyButton().disabled).toBe(true);

    fireEvent.change(textarea, { target: { value: '' } });
    await waitFor(() => expect(misskeyButton().disabled).toBe(false));
    expect(buttonTitle()).toBeNull();
    fireEvent.click(misskeyButton());
    expect(textarea.value).toBe('Misskeyの自己紹介\n😀');
    expect(misskeyFetchCount).toBe(1);
  });

  it('accepts 1500 characters and blocks 1501 character saves', async () => {
    profileState = { bio: 'あ'.repeat(1500), hide_past_events: false };
    renderPage();

    const textarea = await screen.findByDisplayValue('あ'.repeat(1500));
    expect(screen.getByText('1500 / 1500')).toBeTruthy();
    expect(textarea.getAttribute('aria-invalid')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'プロフィールを保存' }));
    await waitFor(() => expect(savedProfiles).toHaveLength(1));

    cleanup();
    savedProfiles = [];
    profileState = { bio: 'あ'.repeat(1501), hide_past_events: false };
    renderPage();
    const tooLongTextarea = await screen.findByDisplayValue('あ'.repeat(1501));
    expect(screen.getByText('1501 / 1500')).toBeTruthy();
    expect(tooLongTextarea.getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'プロフィールを保存' }));
    expect(await screen.findByText('自己紹介文は1500文字以内で入力してください')).toBeTruthy();
    expect(savedProfiles).toHaveLength(0);
  });

  it('fetches again when the active account changes', async () => {
    const { rerender } = renderPage();
    await screen.findByDisplayValue('既存の自己紹介');
    await waitFor(() => expect(misskeyButton().disabled).toBe(false));
    expect(misskeyFetchCount).toBe(1);

    authMock.user = {
      ...authMock.user,
      id: 'user-2',
      misskey_username: 'bob',
      misskey_host: 'other.example',
    };
    rerender(
      <StrictMode>
        <MemoryRouter>
          <DialogProvider>
            <SettingsPage />
          </DialogProvider>
        </MemoryRouter>
      </StrictMode>,
    );

    await waitFor(() => expect(misskeyFetchCount).toBe(2));
    await waitFor(() => expect(misskeyButton().disabled).toBe(false));
    expect(screen.getByText('@bob@other.example の自己紹介文を入力欄に反映します')).toBeTruthy();
  });
});
