import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@shared/api/client';
import type { CreateEventInput } from '@shared/types';
import { createEventWithImage } from './eventApi';

vi.mock('@shared/api/client', () => ({
  api: vi.fn(),
}));

const mockedApi = vi.mocked(api);

const payload: CreateEventInput = { title: 't', schedule_mode: 'normal' };
const file = () => new File(['dummy'], 'cover.jpg', { type: 'image/jpeg' });

describe('createEventWithImage', () => {
  beforeEach(() => {
    mockedApi.mockReset();
  });

  it('creates the event before uploading the image, using the returned id', async () => {
    mockedApi
      .mockResolvedValueOnce({ id: 'event-1', title: 't' })
      .mockResolvedValueOnce({ has_ogp_image: true });

    const result = await createEventWithImage(payload, file());

    expect(result.imageFailed).toBe(false);
    expect(result.event.id).toBe('event-1');
    expect(mockedApi).toHaveBeenCalledTimes(2);
    expect(mockedApi).toHaveBeenNthCalledWith(1, '/events', expect.any(Object));
    expect(mockedApi).toHaveBeenNthCalledWith(2, '/events/event-1/image', expect.any(Object));

    const createOpts = mockedApi.mock.calls[0][1] as RequestInit;
    expect(createOpts.method).toBe('POST');
    expect(JSON.parse(createOpts.body as string)).toEqual(payload);

    const uploadOpts = mockedApi.mock.calls[1][1] as RequestInit;
    expect(uploadOpts.method).toBe('POST');
    const uploaded = (uploadOpts.body as FormData).get('image') as File;
    expect(uploaded.name).toBe('cover.jpg');
    expect(uploaded.type).toBe('image/jpeg');
  });

  it('skips the upload entirely when no file is selected', async () => {
    mockedApi.mockResolvedValueOnce({ id: 'event-2', title: 't' });

    const result = await createEventWithImage(payload, null);

    expect(result.imageFailed).toBe(false);
    expect(result.event.id).toBe('event-2');
    expect(mockedApi).toHaveBeenCalledTimes(1);
    expect(mockedApi).toHaveBeenCalledWith('/events', expect.any(Object));
  });

  it('returns the created event with imageFailed when the upload fails after creation', async () => {
    mockedApi
      .mockResolvedValueOnce({ id: 'event-3', title: 't' })
      .mockRejectedValueOnce(new Error('画像が大きすぎます'));

    const result = await createEventWithImage(payload, file());

    expect(result.event.id).toBe('event-3');
    expect(result.imageFailed).toBe(true);
    expect(mockedApi).toHaveBeenCalledTimes(2);
    expect(mockedApi).toHaveBeenNthCalledWith(1, '/events', expect.any(Object));
    expect(mockedApi).toHaveBeenNthCalledWith(2, '/events/event-3/image', expect.any(Object));
  });
});
