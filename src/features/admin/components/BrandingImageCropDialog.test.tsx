import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BrandingImageCropDialog } from './BrandingImageCropDialog';

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  naturalWidth = 1200;
  naturalHeight = 800;
  private source = '';
  get src() {
    return this.source;
  }
  set src(value: string) {
    this.source = value;
    queueMicrotask(() => this.onload?.());
  }
}

beforeEach(() => {
  vi.stubGlobal('Image', FakeImage);
  URL.createObjectURL = vi.fn(() => 'blob:source');
  URL.revokeObjectURL = vi.fn();
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
    fillStyle: '',
    fillRect: vi.fn(),
    drawImage: vi.fn(),
  })) as unknown as HTMLCanvasElement['getContext'];
  HTMLCanvasElement.prototype.toBlob = vi.fn(function (
    this: HTMLCanvasElement,
    callback: BlobCallback,
    type?: string,
  ) {
    callback(new Blob(['x'], { type: type ?? 'image/png' }));
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('BrandingImageCropDialog', () => {
  it('renders both crop ratios and returns cropped blobs on apply', async () => {
    const onApply = vi.fn();
    render(
      <BrandingImageCropDialog
        file={new File(['x'], 'photo.png', { type: 'image/png' })}
        onCancel={vi.fn()}
        onApply={onApply}
      />,
    );

    expect(await screen.findByText('ロゴ・アイコン（正方形）')).toBeTruthy();
    expect(screen.getByText('OGP（1200×630）')).toBeTruthy();
    expect(screen.getByLabelText('拡大')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('拡大'), { target: { value: '2' } });
    expect(screen.getByText('200%')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'OGP（1200×630）' }));
    expect(screen.getByRole('tab', { name: 'OGP（1200×630）' }).getAttribute('aria-selected')).toBe(
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'この範囲に決定' }));
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    const images = onApply.mock.calls[0][0];
    expect(images.icon).toBeInstanceOf(Blob);
    expect(images.ogImage).toBeInstanceOf(Blob);
    expect(images.icon.type).toBe('image/png');
    expect(images.ogImage.type).toBe('image/jpeg');
  });

  it('cancels with the cancel button and escape key', async () => {
    const onCancel = vi.fn();
    render(
      <BrandingImageCropDialog
        file={new File(['x'], 'photo.png', { type: 'image/png' })}
        onCancel={onCancel}
        onApply={vi.fn()}
      />,
    );
    await screen.findByText('ロゴ・アイコン（正方形）');
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('traps focus inside the dialog and restores focus on unmount', async () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    const { unmount } = render(
      <BrandingImageCropDialog
        file={new File(['x'], 'photo.png', { type: 'image/png' })}
        onCancel={vi.fn()}
        onApply={vi.fn()}
      />,
    );
    await screen.findByText('ロゴ・アイコン（正方形）');
    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(dialog);

    const close = screen.getByRole('button', { name: '閉じる' });
    const apply = screen.getByRole('button', { name: 'この範囲に決定' });
    apply.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close);

    close.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(apply);

    unmount();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('shows an error when the image cannot be loaded', async () => {
    class ErrorImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal('Image', ErrorImage);
    render(
      <BrandingImageCropDialog
        file={new File(['x'], 'photo.png', { type: 'image/png' })}
        onCancel={vi.fn()}
        onApply={vi.fn()}
      />,
    );
    expect(await screen.findByText(/画像を読み込めませんでした/)).toBeTruthy();
  });
});
