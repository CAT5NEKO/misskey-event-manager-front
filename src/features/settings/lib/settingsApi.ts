import { api } from '@shared/api/client';
import type { ProfileSettings, User } from '@shared/types';

export function updateNotifyOnEventDay(enabled: boolean): Promise<User> {
  return api<User>('/auth/me/settings', {
    method: 'PUT',
    body: JSON.stringify({ notify_on_event_day: enabled }),
  });
}

export function getProfileSettings(): Promise<ProfileSettings> {
  return api<ProfileSettings>('/auth/me/profile');
}

export function updateProfileSettings(
  bio: string,
  hidePastEvents: boolean,
): Promise<ProfileSettings> {
  return api<ProfileSettings>('/auth/me/profile', {
    method: 'PUT',
    body: JSON.stringify({ bio, hide_past_events: hidePastEvents }),
  });
}
