import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppLogo } from '@design-system/layout/AppLogo';
import { applyBrandingSnapshot, refreshBranding, useBranding } from './useBranding';

const apiMock = vi.hoisted(() => vi.fn());

vi.mock('@shared/api/client', () => ({
  api: apiMock,
  apiAssetUrl: (path: string) => `http://api.test${path}`,
}));

function Probe() {
  const branding = useBranding();
  return (
    <div>
      <span data-testid="accent">{branding.accentColor}</span>
      <span data-testid="logo">{branding.logoUrl ?? 'none'}</span>
      <span data-testid="custom">{String(branding.hasCustomImage)}</span>
    </div>
  );
}

afterEach(() => {
  cleanup();
  apiMock.mockReset();
  applyBrandingSnapshot({ accentColor: '#86b300', logoUrl: null, hasCustomImage: false });
  document.documentElement.removeAttribute('style');
});

describe('useBranding', () => {
  it('loads config and applies accent colors to the document', async () => {
    apiMock.mockResolvedValue({
      accent_color: '#3366cc',
      has_custom_branding: true,
      icon_url: '/branding/icon?v=1',
      branding_version: '1',
    });
    render(<Probe />);
    await act(async () => {
      await refreshBranding();
    });

    await waitFor(() => {
      expect(screen.getByTestId('accent').textContent).toBe('#3366cc');
      expect(screen.getByTestId('logo').textContent).toBe('http://api.test/branding/icon?v=1');
      expect(screen.getByTestId('custom').textContent).toBe('true');
    });
    expect(document.documentElement.style.getPropertyValue('--ds-color-accent')).toBe('#3366cc');
  });

  it('falls back to default branding when config fetch fails', async () => {
    apiMock.mockRejectedValue(new Error('network error'));
    render(<Probe />);
    await act(async () => {
      await refreshBranding();
    });
    expect(screen.getByTestId('logo').textContent).toBe('none');
  });

  it('shows the custom logo image and falls back to the default icon on load error', async () => {
    applyBrandingSnapshot({
      accentColor: '#3366cc',
      logoUrl: 'http://api.test/branding/icon?v=2',
      hasCustomImage: true,
    });
    render(<AppLogo className="h-10 w-10" />);
    const image = document.querySelector('img');
    expect(image).not.toBeNull();
    expect(image?.getAttribute('src')).toBe('http://api.test/branding/icon?v=2');

    fireEvent.error(image!);
    await waitFor(() => {
      expect(document.querySelector('img')).toBeNull();
      expect(document.querySelector('svg')).not.toBeNull();
    });
  });

  it('renders the default icon without a custom logo', () => {
    render(<AppLogo className="h-10 w-10" />);
    expect(document.querySelector('img')).toBeNull();
    expect(document.querySelector('svg')).not.toBeNull();
  });
});
