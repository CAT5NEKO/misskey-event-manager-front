import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@shared/api/client';
import type { User } from '@shared/types';
import { updateNotifyOnEventDay } from './settingsApi';

vi.mock('@shared/api/client', () => ({
  api: vi.fn(),
}));

const mockedApi = vi.mocked(api);

const updatedUser: User = {
  id: 'user-1',
  misskey_username: 'alice',
  misskey_host: 'misskey.example',
  name: 'Alice',
  avatar_url: null,
  is_admin: false,
  is_active: true,
  notify_on_event_day: true,
  last_login_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-17T00:00:00Z',
};

describe('updateNotifyOnEventDay', () => {
  beforeEach(() => {
    mockedApi.mockReset();
  });

  it('sends the enabled flag to the settings endpoint and returns the updated user', async () => {
    mockedApi.mockResolvedValueOnce(updatedUser);

    const result = await updateNotifyOnEventDay(true);

    expect(result).toEqual(updatedUser);
    expect(mockedApi).toHaveBeenCalledTimes(1);
    expect(mockedApi).toHaveBeenCalledWith('/auth/me/settings', {
      method: 'PUT',
      body: JSON.stringify({ notify_on_event_day: true }),
    });
  });

  it('sends false when disabling the setting', async () => {
    mockedApi.mockResolvedValueOnce({ ...updatedUser, notify_on_event_day: false });

    const result = await updateNotifyOnEventDay(false);

    expect(result.notify_on_event_day).toBe(false);
    expect(mockedApi).toHaveBeenCalledWith('/auth/me/settings', {
      method: 'PUT',
      body: JSON.stringify({ notify_on_event_day: false }),
    });
  });

  it('propagates API failures', async () => {
    mockedApi.mockRejectedValueOnce(new Error('更新に失敗しました'));

    await expect(updateNotifyOnEventDay(true)).rejects.toThrow('更新に失敗しました');
  });
});
