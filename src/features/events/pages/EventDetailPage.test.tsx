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
    expect(screen.getByRole('button', { name: 'Misskeyで共有' })).toBeTruthy();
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
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = new URL(writeText.mock.calls[0][0] as string);
    expect(copied.pathname).toBe('/events/evt-1');
    expect(copied.searchParams.get('via')).toBe('alpha.example');
    expect(copied.searchParams.has('from')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Misskeyで共有' }));
    expect(open).toHaveBeenCalledTimes(1);
    const shareUrl = new URL(open.mock.calls[0][0] as string);
    expect(shareUrl.origin).toBe('https://alpha.example');
    expect(shareUrl.pathname).toBe('/share');
    expect(shareUrl.searchParams.get('text')).toBe('テストイベント');
    expect(new URL(shareUrl.searchParams.get('url') ?? '').searchParams.get('via')).toBe(
      'alpha.example',
    );
  });
});
