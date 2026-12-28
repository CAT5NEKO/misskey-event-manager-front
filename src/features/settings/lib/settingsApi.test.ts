import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@shared/api/client';
import type { User } from '@shared/types';
import {
  getMisskeyProfileBio,
  getProfileSettings,
  updateNotifyOnEventDay,
  updateProfileSettings,
} from './settingsApi';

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

describe('profile settings API', () => {
  beforeEach(() => {
    mockedApi.mockReset();
  });

  it('loads profile settings from the profile settings endpoint', async () => {
    const settings = { bio: 'こんにちは', hide_past_events: true };
    mockedApi.mockResolvedValueOnce(settings);

    const result = await getProfileSettings();

    expect(result).toEqual(settings);
    expect(mockedApi).toHaveBeenCalledWith('/auth/me/profile');
  });

  it('sends bio and hide_past_events to the profile settings endpoint', async () => {
    const settings = { bio: '  updated  ', hide_past_events: false };
    mockedApi.mockResolvedValueOnce(settings);

    const result = await updateProfileSettings('  updated  ', false);

    expect(result).toEqual(settings);
    expect(mockedApi).toHaveBeenCalledWith('/auth/me/profile', {
      method: 'PUT',
      body: JSON.stringify({ bio: '  updated  ', hide_past_events: false }),
    });
  });

  it('propagates profile update failures', async () => {
    mockedApi.mockRejectedValueOnce(new Error('自己紹介文は1500文字以内で入力してください'));

    await expect(updateProfileSettings('x', false)).rejects.toThrow(
      '自己紹介文は1500文字以内で入力してください',
    );
  });
});

describe('misskey profile bio API', () => {
  beforeEach(() => {
    mockedApi.mockReset();
  });

  it('loads the bio from the misskey profile endpoint', async () => {
    mockedApi.mockResolvedValueOnce({ bio: 'Misskeyの自己紹介' });

    const result = await getMisskeyProfileBio();

    expect(result).toEqual({ bio: 'Misskeyの自己紹介' });
    expect(mockedApi).toHaveBeenCalledWith('/auth/me/profile/misskey');
  });

  it('propagates misskey profile fetch failures', async () => {
    mockedApi.mockRejectedValueOnce(new Error('Misskeyのプロフィールを取得できませんでした'));

    await expect(getMisskeyProfileBio()).rejects.toThrow(
      'Misskeyのプロフィールを取得できませんでした',
    );
  });
});
