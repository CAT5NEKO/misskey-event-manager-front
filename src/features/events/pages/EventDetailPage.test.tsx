import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogProvider } from '@design-system/index';
import type { Event } from '@shared/types';

const apiMock = vi.hoisted(() => vi.fn());
const apiBlobMock = vi.hoisted(() => vi.fn());
const authState = vi.hoisted(() => ({
  user: null as { id: string; misskey_host: string } | null,
}));

vi.mock('@shared/api/client', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
  api: apiMock,
  apiBlob: apiBlobMock,
  eventOGPImageUrl: () => '',
}));

vi.mock('@features/auth/hooks/useAuth', () => ({
  useAuth: () => authState,
}));

vi.mock('@shared/hooks/useAppName', () => ({
  useAppName: () => 'miSchedule',
}));

import { EventDetailPage } from './EventDetailPage';

const eventFixture: Event = {
  id: 'e1',
  creator_id: 'creator-1',
  title: '合成テスト予定',
  description: '合成テスト用の説明です。',
  location: null,
  notes: null,
  event_date: null,
  deadline: null,
  status: 'active',
  link_only: false,
  login_required: false,
  schedule_mode: 'normal',
  candidate_dates: [],
  finalized_at: null,
  created_at: '2026-12-28T00:00:00Z',
  updated_at: '2026-12-28T00:00:00Z',
  creator: {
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
  },
  participants: [
    {
      id: 'p1',
      event_id: 'e1',
      user_id: 'creator-1',
      status: 'attending',
      created_at: '2026-12-28T00:00:00Z',
      updated_at: '2026-12-28T00:00:00Z',
      user: {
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
      },
    },
  ],
  current_user_status: null,
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/events/e1']}>
      <DialogProvider>
        <Routes>
          <Route path="/events/:id" element={<EventDetailPage />} />
          <Route path="/" element={<div>home</div>} />
        </Routes>
      </DialogProvider>
    </MemoryRouter>,
  );
}

describe('EventDetailPage', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/events/e1');
    apiMock.mockReset();
    apiBlobMock.mockReset();
    authState.user = null;
    apiMock.mockResolvedValue(eventFixture);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders a public event for an anonymous viewer without needing login', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: '合成テスト予定' })).toBeTruthy();
    expect(screen.getByText('参加表明にはMisskeyアカウントでのログインが必要です')).toBeTruthy();
  });

  it('renders a public event using the active logged-in account', async () => {
    authState.user = { id: 'viewer-1', misskey_host: 'beta.example' };
    renderPage();
    expect(await screen.findByRole('heading', { name: '合成テスト予定' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Misskeyで共有' })).toBeTruthy();
  });

  it('copies and shares event links with the active account instance', async () => {
    authState.user = { id: 'viewer-1', misskey_host: 'alpha.example' };
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderPage();
    await screen.findByRole('heading', { name: '合成テスト予定' });

    fireEvent.click(screen.getByRole('button', { name: '共有' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = new URL(writeText.mock.calls[0][0] as string);
    expect(copied.pathname).toBe('/events/e1');
    expect(copied.searchParams.get('via')).toBe('alpha.example');
    expect(copied.searchParams.has('from')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Misskeyで共有' }));
    expect(open).toHaveBeenCalledTimes(1);
    const shareUrl = new URL(open.mock.calls[0][0] as string);
    expect(shareUrl.origin).toBe('https://alpha.example');
    expect(shareUrl.pathname).toBe('/share');
    expect(shareUrl.searchParams.get('text')).toBe('合成テスト予定');
    expect(new URL(shareUrl.searchParams.get('url') ?? '').searchParams.get('via')).toBe(
      'alpha.example',
    );
  });
});
