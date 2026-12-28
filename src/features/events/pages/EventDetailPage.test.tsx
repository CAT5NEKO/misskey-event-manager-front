import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogProvider } from '@design-system/index';
import { refreshAppName } from '@shared/hooks/useAppName';
import type { Event, User } from '@shared/types';

const apiMock = vi.hoisted(() => {
  const fn = vi.fn();
  fn.mockResolvedValue({ name: 'miSchedule' });
  return fn;
});

const apiBlobMock = vi.hoisted(() => vi.fn());
const authState = vi.hoisted(() => ({
  user: null as User | null,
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
  return {
    api: apiMock,
    apiBlob: apiBlobMock,
    ApiError,
    eventOGPImageUrl: () => '',
  };
});

vi.mock('@features/auth/hooks/useAuth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

import { EventDetailPage } from './EventDetailPage';

const creatorUser: User = {
  id: 'creator-1',
  misskey_username: 'creator',
  misskey_host: 'alpha.example',
  name: 'Synthetic Creator',
  avatar_url: null,
  is_admin: false,
  is_active: true,
  notify_on_event_day: true,
  last_login_at: null,
  created_at: '2026-12-28T00:00:00Z',
  updated_at: '2026-12-28T00:00:00Z',
};

const eventFixture: Event = {
  id: 'evt-1',
  creator_id: creatorUser.id,
  title: 'テストイベント',
  description: '合成テスト用の説明です。',
  location: null,
  notes: null,
  contact_url: null,
  event_date: null,
  deadline: null,
  notification_timing: [],
  status: 'active',
  link_only: false,
  login_required: false,
  schedule_mode: 'normal',
  candidate_dates: [],
  has_ogp_image: false,
  finalized_at: null,
  created_at: '2026-12-28T00:00:00Z',
  updated_at: '2026-12-28T00:00:00Z',
  creator: creatorUser,
  participants: [],
  availability: [],
};

let currentAppName = 'CustomApp';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/events/${eventFixture.id}`]}>
      <Routes>
        <Route
          path="/events/:id"
          element={
            <DialogProvider>
              <EventDetailPage />
            </DialogProvider>
          }
        />
        <Route path="/" element={<div>home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  window.history.replaceState({}, '', `/events/${eventFixture.id}`);
  currentAppName = 'CustomApp';
  apiMock.mockReset();
  apiMock.mockImplementation(async (path: string) => {
    if (path === '/app/name') {
      return { name: currentAppName };
    }
    if (path === `/events/${eventFixture.id}`) {
      return eventFixture;
    }
    throw new Error(`unexpected api call: ${path}`);
  });
  apiBlobMock.mockReset();
  authState.user = null;
  document.title = 'initial';
  await act(async () => {
    await refreshAppName();
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('EventDetailPage title', () => {
  it('uses the custom app name and restores it when leaving the page', async () => {
    const { unmount } = renderPage();

    await screen.findByText('テストイベント');
    await waitFor(() => {
      expect(document.title).toBe('テストイベント - CustomApp');
    });
    expect(document.title).not.toContain('miSchedule');

    currentAppName = 'RenamedApp';
    await act(async () => {
      await refreshAppName();
    });
    await waitFor(() => {
      expect(document.title).toBe('テストイベント - RenamedApp');
    });

    unmount();
    expect(document.title).toBe('RenamedApp');
  });
});

describe('EventDetailPage public view and sharing', () => {
  it('renders a public event for an anonymous viewer without needing login', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'テストイベント' })).toBeTruthy();
    expect(screen.getByText('参加表明にはMisskeyアカウントでのログインが必要です')).toBeTruthy();
  });

  it('renders a public event using the active logged-in account', async () => {
    authState.user = { ...creatorUser, id: 'viewer-1', misskey_host: 'beta.example' };
    renderPage();
    expect(await screen.findByRole('heading', { name: 'テストイベント' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '共有' }));
    expect(screen.getByRole('menuitem', { name: 'Misskeyで共有' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'その他の操作' })).toBeNull();
  });

  it('copies and shares event links with the active account instance', async () => {
    authState.user = { ...creatorUser, id: 'viewer-1', misskey_host: 'alpha.example' };
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderPage();
    await screen.findByRole('heading', { name: 'テストイベント' });

    fireEvent.click(screen.getByRole('button', { name: '共有' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'リンクをコピー' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = new URL(writeText.mock.calls[0][0] as string);
    expect(copied.pathname).toBe('/events/evt-1');
    expect(copied.searchParams.get('via')).toBe('alpha.example');
    expect(copied.searchParams.has('from')).toBe(false);
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'コピー完了' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Misskeyで共有' }));
    expect(open).toHaveBeenCalledTimes(1);
    const shareUrl = new URL(open.mock.calls[0][0] as string);
    expect(shareUrl.origin).toBe('https://alpha.example');
    expect(shareUrl.pathname).toBe('/share');
    expect(shareUrl.searchParams.get('text')).toBe('テストイベント');
    expect(new URL(shareUrl.searchParams.get('url') ?? '').searchParams.get('via')).toBe(
      'alpha.example',
    );
  });

  it('renders description as the main body and supplemental notes as a callout', async () => {
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/app/name') return { name: currentAppName };
      if (path === `/events/${eventFixture.id}`) {
        return { ...eventFixture, notes: '持ち物があります。\n雨天決行です。' };
      }
      throw new Error(`unexpected api call: ${path}`);
    });
    renderPage();
    await screen.findByRole('heading', { name: 'テストイベント' });
    expect(screen.getByRole('heading', { name: 'イベントの説明' })).toBeTruthy();
    expect(screen.getByText('補足メモ')).toBeTruthy();
    expect(screen.getByText(/持ち物があります/)).toBeTruthy();
  });

  it('shows owner actions in the menu and closes it with Escape or outside click', async () => {
    authState.user = creatorUser;
    renderPage();
    await screen.findByRole('heading', { name: 'テストイベント' });
    const trigger = screen.getByRole('button', { name: 'その他の操作' });
    fireEvent.click(trigger);
    expect(screen.getByRole('menuitem', { name: '編集' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: '中止' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: '削除' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: '延期' })).toBeNull();
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('その他の操作');

    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('postpones a scheduled event with confirmation and updates the view', async () => {
    authState.user = creatorUser;
    let currentEvent: Event = {
      ...eventFixture,
      event_date: new Date(Date.now() + 86400000).toISOString(),
    };
    apiMock.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === '/app/name') return { name: currentAppName };
      if (path === `/events/${eventFixture.id}`) {
        if (options?.method === 'PUT') {
          currentEvent = { ...currentEvent, status: 'postponed' };
        }
        return currentEvent;
      }
      throw new Error(`unexpected api call: ${path}`);
    });
    renderPage();
    await screen.findByRole('heading', { name: 'テストイベント' });
    fireEvent.click(screen.getByRole('button', { name: 'その他の操作' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '延期' }));
    expect(screen.getByRole('heading', { name: 'イベント延期' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '延期にする' }));
    expect(await screen.findByText('このイベントは延期されています。')).toBeTruthy();
    expect(screen.getAllByText('延期').length).toBeGreaterThan(0);
    expect(apiMock).toHaveBeenCalledWith(
      `/events/${eventFixture.id}`,
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ status: 'postponed' }),
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'その他の操作' }));
    expect(screen.queryByRole('menuitem', { name: '延期' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: '編集' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: '削除' })).toBeTruthy();
  });

  it('disables the management menu while postponing and reports errors', async () => {
    authState.user = creatorUser;
    let rejectPut = (_error: Error) => {};
    apiMock.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === '/app/name') return { name: currentAppName };
      if (path === `/events/${eventFixture.id}`) {
        if (options?.method === 'PUT') {
          return new Promise((_, reject) => {
            rejectPut = reject;
          });
        }
        return { ...eventFixture, event_date: new Date(Date.now() + 86400000).toISOString() };
      }
      throw new Error(`unexpected api call: ${path}`);
    });
    renderPage();
    await screen.findByRole('heading', { name: 'テストイベント' });
    fireEvent.click(screen.getByRole('button', { name: 'その他の操作' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '延期' }));
    fireEvent.click(screen.getByRole('button', { name: '延期にする' }));
    const trigger = screen.getByRole('button', { name: 'その他の操作' }) as HTMLButtonElement;
    await waitFor(() => expect(trigger.disabled).toBe(true));
    rejectPut(new Error('延期エラー'));
    expect(await screen.findByText('延期エラー')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(trigger.disabled).toBe(false));
  });
});
