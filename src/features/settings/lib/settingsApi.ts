import { api } from '@shared/api/client';
import type { User } from '@shared/types';

export function updateNotifyOnEventDay(enabled: boolean): Promise<User> {
  return api<User>('/auth/me/settings', {
    method: 'PUT',
    body: JSON.stringify({ notify_on_event_day: enabled }),
  });
}
