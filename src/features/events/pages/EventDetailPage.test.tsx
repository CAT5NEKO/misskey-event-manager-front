import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogProvider } from '@design-system/index';
import { refreshAppName } from '@shared/hooks/useAppName';
import type { Event } from '@shared/types';

const apiMock = vi.hoisted(() => {
  const fn = vi.fn();
  fn.mockResolvedValue({ name: 'miSchedule' });
  return fn;
});

const apiBlobMock = vi.hoisted(() => vi.fn());
const authState = vi.hoisted(() => ({
  user: {
    id: 'user-1',
    misskey_username: 'tester',
    misskey_host: 'example.com',
    name: 'Tester',
    avatar_url: null,
    is_admin: false,
    is_active: true,
    notify_on_event_day: false,
    last_login_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  },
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

const eventFixture: Event = {
  id: 'evt-1',
  creator_id: 'user-1',
  title: 'テストイベント',
  description: null,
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
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  creator: authState.user,
  participants: [],
  availability: [],
};

let currentAppName = 'CustomApp';

beforeEach(async () => {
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
  document.title = 'initial';
  await act(async () => {
    await refreshAppName();
  });
});

afterEach(() => {
  cleanup();
});

describe('EventDetailPage title', () => {
  it('uses the custom app name and restores it when leaving the page', async () => {
    const { unmount } = render(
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
        </Routes>
      </MemoryRouter>,
    );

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
