import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogProvider } from '@design-system/index';
import type { Event, User } from '@shared/types';

const apiMock = vi.hoisted(() => vi.fn());
const apiBlobMock = vi.hoisted(() => vi.fn());
const createEventWithImageMock = vi.hoisted(() => vi.fn());

vi.mock('@shared/api/client', () => ({
  api: apiMock,
  apiBlob: apiBlobMock,
}));

vi.mock('@features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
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
  }),
}));

vi.mock('../lib/eventApi', () => ({
  createEventWithImage: createEventWithImageMock,
}));

import { CreateEditEventPage } from './CreateEditEventPage';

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
  description: '既存の説明',
  location: null,
  notes: '既存の補足メモ',
  contact_url: null,
  event_date: '2099-01-01T00:00:00Z',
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

function renderEdit(event: Event) {
  apiMock.mockImplementation(async (path: string) => {
    if (path === `/events/${event.id}`) return event;
    if (path === '/events/remaining') return { max: 0, current: 0 };
    throw new Error(`unexpected api call: ${path}`);
  });
  return render(
    <MemoryRouter initialEntries={[`/events/${event.id}/edit`]}>
      <DialogProvider>
        <Routes>
          <Route path="/events/:id/edit" element={<CreateEditEventPage />} />
          <Route path="/events/new" element={<CreateEditEventPage />} />
        </Routes>
      </DialogProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  apiMock.mockReset();
  apiBlobMock.mockReset();
  createEventWithImageMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe('CreateEditEventPage memo UI', () => {
  it('renders description and supplemental memo as separate fields with counters', async () => {
    apiMock.mockImplementation(async (path: string) => {
      if (path === '/events/remaining') return { max: 0, current: 0 };
      throw new Error(`unexpected api call: ${path}`);
    });
    render(
      <MemoryRouter initialEntries={['/events/new']}>
        <DialogProvider>
          <Routes>
            <Route path="/events/new" element={<CreateEditEventPage />} />
          </Routes>
        </DialogProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('イベントの説明')).toBeTruthy();
    expect(screen.getByText('補足メモ')).toBeTruthy();
    expect(screen.getByText('0 / 5000')).toBeTruthy();
    expect(screen.getByText('0 / 255')).toBeTruthy();

    const description = screen.getByPlaceholderText('イベントの内容、集合場所、持ち物など');
    const notes = screen.getByPlaceholderText('定員や注意事項など、短い補足があれば');
    fireEvent.change(description, { target: { value: 'abc' } });
    fireEvent.change(notes, { target: { value: 'x' } });
    expect(screen.getByText('3 / 5000')).toBeTruthy();
    expect(screen.getByText('1 / 255')).toBeTruthy();
  });

  it('shows the postpone status tab only when the schedule is fixed', async () => {
    const { unmount } = renderEdit(eventFixture);
    await waitFor(() =>
      expect((screen.getByDisplayValue('テストイベント') as HTMLInputElement).value).toBe(
        'テストイベント',
      ),
    );
    fireEvent.click(screen.getByText('詳細設定'));
    expect(screen.getByRole('tab', { name: '延期' })).toBeTruthy();
    unmount();

    cleanup();
    renderEdit({ ...eventFixture, id: 'evt-2', event_date: null });
    await waitFor(() =>
      expect((screen.getByDisplayValue('テストイベント') as HTMLInputElement).value).toBe(
        'テストイベント',
      ),
    );
    fireEvent.click(screen.getByText('詳細設定'));
    expect(screen.queryByRole('tab', { name: '延期' })).toBeNull();

    cleanup();
    renderEdit({ ...eventFixture, id: 'evt-3', status: 'postponed' });
    await waitFor(() =>
      expect((screen.getByDisplayValue('テストイベント') as HTMLInputElement).value).toBe(
        'テストイベント',
      ),
    );
    fireEvent.click(screen.getByText('詳細設定'));
    expect(screen.getByRole('tab', { name: '延期' })).toBeTruthy();
  });
});
