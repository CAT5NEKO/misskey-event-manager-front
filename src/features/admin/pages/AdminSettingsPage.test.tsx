import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogProvider } from '@design-system/index';
import { refreshAppName, useAppName } from '@shared/hooks/useAppName';
import { applyBrandingSnapshot } from '@shared/hooks/useBranding';
import { AdminSettingsPage } from './AdminSettingsPage';

const apiMock = vi.hoisted(() => {
  const fn = vi.fn();
  fn.mockResolvedValue({ name: 'miSchedule' });
  return fn;
});

vi.mock('@shared/api/client', () => ({
  api: apiMock,
  apiAssetUrl: (path: string) => `http://api.test${path}`,
}));

let currentAppName = 'CurrentApp';
let savedPayloads: Record<string, unknown>[] = [];
let savedBrandingForms: FormData[] = [];
let currentBranding = {
  app_name: 'CurrentApp',
  accent_color: '#86b300',
  has_custom_image: false,
  version: 'default-86b300',
  icon_url: '/branding/icon?v=default-86b300',
  og_image_url: '/branding/og-image?v=default-86b300',
};

function Probe() {
  return <span data-testid="app-name">{useAppName()}</span>;
}

beforeEach(async () => {
  currentAppName = 'CurrentApp';
  savedPayloads = [];
  savedBrandingForms = [];
  currentBranding = {
    app_name: 'CurrentApp',
    accent_color: '#86b300',
    has_custom_image: false,
    version: 'default-86b300',
    icon_url: '/branding/icon?v=default-86b300',
    og_image_url: '/branding/og-image?v=default-86b300',
  };
  apiMock.mockReset();
  apiMock.mockImplementation(async (path: string, options?: RequestInit) => {
    if (path === '/app/name') return { name: currentAppName };
    if (path === '/admin/branding' && options?.method === 'PUT') {
      const form = options.body as FormData;
      savedBrandingForms.push(form);
      const appName = String(form.get('app_name'));
      const accent = String(form.get('accent_color'));
      currentAppName = appName;
      currentBranding = {
        app_name: appName,
        accent_color: accent,
        has_custom_image: currentBranding.has_custom_image && form.get('remove_image') !== '1',
        version: 'saved',
        icon_url: `/branding/icon?v=saved`,
        og_image_url: `/branding/og-image?v=saved`,
      };
      return currentBranding;
    }
    if (path === '/admin/branding') return { ...currentBranding };
    if (path === '/admin/settings' && options?.method === 'PUT') {
      const payload = JSON.parse(String(options.body)) as Record<string, unknown>;
      savedPayloads.push(payload);
      return { message: 'settings updated' };
    }
    if (path === '/admin/settings') {
      return {
        'app.name': currentAppName,
        'theme.accent_color': '#86b300',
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
  applyBrandingSnapshot({ accentColor: '#86b300', logoUrl: null, hasCustomImage: false });
  document.documentElement.removeAttribute('style');
});

describe('AdminSettingsPage', () => {
  it('saves only system settings from the system tab', async () => {
    render(
      <DialogProvider>
        <AdminSettingsPage />
      </DialogProvider>,
    );

    fireEvent.change(await screen.findByDisplayValue('1440'), {
      target: { value: '60,120' },
    });
    fireEvent.click(screen.getByRole('button', { name: '設定を保存' }));

    await waitFor(() => expect(savedPayloads).toHaveLength(1));
    expect(savedPayloads[0]).toEqual({
      'notification.default_timing': [60, 120],
      'events.max_per_user': 0,
      'users.allow_self_delete': true,
    });
    expect(savedPayloads[0]).not.toHaveProperty('app.name');
    expect(savedPayloads[0]).not.toHaveProperty('theme.accent_color');
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
  });

  it('saves branding name and accent together and updates app name consumers', async () => {
    render(
      <DialogProvider>
        <AdminSettingsPage />
        <Probe />
      </DialogProvider>,
    );

    fireEvent.click(await screen.findByRole('tab', { name: 'ブランディング' }));
    const input = await screen.findByDisplayValue('CurrentApp');

    fireEvent.change(screen.getByLabelText(/インスタンス名/), {
      target: { value: '  New App  ' },
    });
    fireEvent.change(screen.getByLabelText('アクセントカラー'), {
      target: { value: '#3366CC' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ブランディングを保存' }));

    await waitFor(() => expect(savedBrandingForms).toHaveLength(1));
    expect(savedBrandingForms[0].get('app_name')).toBe('New App');
    expect(savedBrandingForms[0].get('accent_color')).toBe('#3366cc');
    await waitFor(() => {
      expect(document.title).toBe('New App');
      expect(screen.getByTestId('app-name').textContent).toBe('New App');
    });
    expect(input).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
  });

  it('shows a warning for very light accent colors and blocks invalid names', async () => {
    render(
      <DialogProvider>
        <AdminSettingsPage />
      </DialogProvider>,
    );

    fireEvent.click(await screen.findByRole('tab', { name: 'ブランディング' }));
    const nameInput = await screen.findByLabelText(/インスタンス名/);
    const colorInput = screen.getByLabelText('アクセントカラー');
    const saveButton = screen.getByRole('button', {
      name: 'ブランディングを保存',
    }) as HTMLButtonElement;

    fireEvent.change(colorInput, { target: { value: '#ffffff' } });
    expect(await screen.findByText(/主ボタンには自動で枠線を付けます/)).toBeTruthy();

    fireEvent.change(nameInput, { target: { value: '   ' } });
    expect(await screen.findByText('アプリ名を入力してください')).toBeTruthy();
    expect(saveButton.disabled).toBe(true);

    fireEvent.change(nameInput, { target: { value: 'Bad\tName' } });
    expect(await screen.findByText('アプリ名に制御文字は使用できません')).toBeTruthy();
    expect(saveButton.disabled).toBe(true);

    fireEvent.change(colorInput, { target: { value: 'red' } });
    expect(await screen.findByText('カラーコードは #RRGGBB 形式で入力してください')).toBeTruthy();
    expect(savedBrandingForms).toHaveLength(0);
  });

  it('rejects non image and oversized files before cropping', async () => {
    const { container } = render(
      <DialogProvider>
        <AdminSettingsPage />
      </DialogProvider>,
    );
    fireEvent.click(await screen.findByRole('tab', { name: 'ブランディング' }));
    await screen.findByRole('button', { name: '画像を選択' });
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    const textFile = new File(['hello'], 'a.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [textFile] } });
    expect(await screen.findByText('PNGまたはJPEGの画像を選択してください')).toBeTruthy();

    const bigFile = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(await screen.findByText('画像は5MB以内で選択してください')).toBeTruthy();
  });
});
