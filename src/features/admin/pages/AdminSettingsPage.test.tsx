import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogProvider } from '@design-system/index';
import { refreshAppName, useAppName } from '@shared/hooks/useAppName';
import { AdminSettingsPage } from './AdminSettingsPage';

const apiMock = vi.hoisted(() => {
  const fn = vi.fn();
  fn.mockResolvedValue({ name: 'miSchedule' });
  return fn;
});

vi.mock('@shared/api/client', () => ({ api: apiMock }));

let currentAppName = 'CurrentApp';
let savedPayloads: Record<string, unknown>[] = [];

function Probe() {
  return <span data-testid="app-name">{useAppName()}</span>;
}

beforeEach(async () => {
  currentAppName = 'CurrentApp';
  savedPayloads = [];
  apiMock.mockReset();
  apiMock.mockImplementation(async (path: string, options?: RequestInit) => {
    if (path === '/app/name') {
      return { name: currentAppName };
    }
    if (path === '/admin/settings' && options?.method === 'PUT') {
      const payload = JSON.parse(String(options.body)) as Record<string, unknown>;
      savedPayloads.push(payload);
      currentAppName = String(payload['app.name']);
      return { message: 'settings updated' };
    }
    if (path === '/admin/settings') {
      return {
        'app.name': currentAppName,
        'notification.default_timing': [1440],
        'events.max_per_user': 0,
        'users.allow_self_delete': true,
      };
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

describe('AdminSettingsPage app name', () => {
  it('updates the document title and app name consumers immediately after saving', async () => {
    render(
      <DialogProvider>
        <AdminSettingsPage />
        <Probe />
      </DialogProvider>,
    );

    const input = await screen.findByDisplayValue('CurrentApp');
    await waitFor(() => {
      expect(document.title).toBe('CurrentApp');
      expect(screen.getByTestId('app-name').textContent).toBe('CurrentApp');
    });

    fireEvent.change(input, { target: { value: '  New App  ' } });
    fireEvent.click(screen.getByRole('button', { name: '設定を保存' }));

    await waitFor(() => {
      expect(document.title).toBe('New App');
      expect(screen.getByTestId('app-name').textContent).toBe('New App');
    });
    expect(savedPayloads).toHaveLength(1);
    expect(savedPayloads[0]['app.name']).toBe('New App');

    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
  });

  it('blocks saving when the app name is blank or contains control characters', async () => {
    render(
      <DialogProvider>
        <AdminSettingsPage />
      </DialogProvider>,
    );

    const input = await screen.findByDisplayValue('CurrentApp');
    const saveButton = screen.getByRole('button', { name: '設定を保存' }) as HTMLButtonElement;

    fireEvent.change(input, { target: { value: '   ' } });
    expect(await screen.findByText('アプリ名を入力してください')).toBeTruthy();
    expect(saveButton.disabled).toBe(true);

    fireEvent.change(input, { target: { value: 'Bad\tName' } });
    expect(await screen.findByText('アプリ名に制御文字は使用できません')).toBeTruthy();
    expect(saveButton.disabled).toBe(true);

    expect(savedPayloads).toHaveLength(0);
  });
});
