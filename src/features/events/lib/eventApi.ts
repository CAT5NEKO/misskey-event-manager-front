import { api } from '@shared/api/client';
import type { CreateEventInput, Event } from '@shared/types';

export interface CreateEventResult {
  event: Event;
  imageFailed: boolean;
}

export async function createEventWithImage(
  payload: CreateEventInput,
  file: File | null,
): Promise<CreateEventResult> {
  const event = await api<Event>('/events', { method: 'POST', body: JSON.stringify(payload) });
  if (!file) {
    return { event, imageFailed: false };
  }
  try {
    const form = new FormData();
    form.append('image', file);
    await api(`/events/${event.id}/image`, { method: 'POST', body: form });
    return { event, imageFailed: false };
  } catch {
    return { event, imageFailed: true };
  }
}
