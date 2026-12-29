import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Button, Spinner, Tabs } from '@design-system/index';
import { cn } from '@design-system/lib/cn';
import {
  ICON_SIZE,
  MAX_ZOOM,
  OG_HEIGHT,
  OG_WIDTH,
  computeCropGeometry,
  type CropGeometry,
  type CropPreset,
  type CropState,
} from '../lib/brandingCrop';

export interface CroppedBrandingImages {
  icon: Blob;
  ogImage: Blob;
}

function cropToBlob(
  image: HTMLImageElement,
  preset: CropPreset,
  geometry: CropGeometry,
): Promise<Blob> {
  const width = preset === 'icon' ? ICON_SIZE : OG_WIDTH;
  const height = preset === 'icon' ? ICON_SIZE : OG_HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('canvas unavailable'));
  if (preset === 'og') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  const sx = geometry.cx - geometry.cropW / 2;
  const sy = geometry.cy - geometry.cropH / 2;
  ctx.drawImage(image, sx, sy, geometry.cropW, geometry.cropH, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('crop failed'));
      },
      preset === 'icon' ? 'image/png' : 'image/jpeg',
      0.9,
    );
  });
}

interface BrandingImageCropDialogProps {
  file: File;
  onCancel: () => void;
  onApply: (images: CroppedBrandingImages) => void;
}

export function BrandingImageCropDialog({ file, onCancel, onApply }: BrandingImageCropDialogProps) {
  const [image, setImage] = useState<{
    element: HTMLImageElement;
    width: number;
    height: number;
  } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [preset, setPreset] = useState<CropPreset>('icon');
  const [crops, setCrops] = useState<Record<CropPreset, CropState>>({
    icon: { zoom: 1, cx: 0, cy: 0 },
    og: { zoom: 1, cx: 0, cy: 0 },
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCancelRef = useRef(onCancel);
  const savingRef = useRef(saving);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  onCancelRef.current = onCancel;
  savingRef.current = saving;
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    cx: number;
    cy: number;
    cropW: number;
    cropH: number;
  } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const element = new Image();
    element.onload = () => {
      setImage({ element, width: element.naturalWidth, height: element.naturalHeight });
      setCrops({
        icon: { zoom: 1, cx: element.naturalWidth / 2, cy: element.naturalHeight / 2 },
        og: { zoom: 1, cx: element.naturalWidth / 2, cy: element.naturalHeight / 2 },
      });
    };
    element.onerror = () => setLoadError(true);
    element.src = url;
    return () => {
      element.onload = null;
      element.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!savingRef.current) {
          event.preventDefault();
          onCancelRef.current();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.tabIndex !== -1);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !focusable.includes(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const previous = previousFocusRef.current;
      if (previous && document.contains(previous)) {
        previous.focus();
      }
    };
  }, []);

  const state = crops[preset];
  const geometry = image ? computeCropGeometry(image, preset, state) : null;

  const updateCrop = (next: Partial<CropState>) => {
    setCrops((prev) => {
      const merged = { ...prev[preset], ...next };
      if (image) {
        const computed = computeCropGeometry(image, preset, merged);
        merged.cx = computed.cx;
        merged.cy = computed.cy;
      }
      return { ...prev, [preset]: merged };
    });
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!image || !geometry || !viewportRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      cx: geometry.cx,
      cy: geometry.cy,
      cropW: geometry.cropW,
      cropH: geometry.cropH,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const viewport = viewportRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !viewport) return;
    const rect = viewport.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dx = ((event.clientX - drag.startX) * drag.cropW) / rect.width;
    const dy = ((event.clientY - drag.startY) * drag.cropH) / rect.height;
    updateCrop({ cx: drag.cx - dx, cy: drag.cy - dy });
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  };

  const resetCrop = () => {
    if (!image) return;
    updateCrop({ zoom: 1, cx: image.width / 2, cy: image.height / 2 });
  };

  const handleApply = async () => {
    if (!image) return;
    setSaving(true);
    setError('');
    try {
      const iconGeometry = computeCropGeometry(image, 'icon', crops.icon);
      const ogGeometry = computeCropGeometry(image, 'og', crops.og);
      const [icon, ogImage] = await Promise.all([
        cropToBlob(image.element, 'icon', iconGeometry),
        cropToBlob(image.element, 'og', ogGeometry),
      ]);
      onApply({ icon, ogImage });
    } catch {
      setError('画像を切り取れませんでした');
      setSaving(false);
    }
  };

  const imageStyle =
    image && geometry
      ? {
          width: `${(image.width / geometry.cropW) * 100}%`,
          height: `${(image.height / geometry.cropH) * 100}%`,
          left: `${(-(geometry.cx - geometry.cropW / 2) / geometry.cropW) * 100}%`,
          top: `${(-(geometry.cy - geometry.cropH / 2) / geometry.cropH) * 100}%`,
        }
      : undefined;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ds-overlay p-3 sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="crop-dialog-title"
        tabIndex={-1}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-ds-lg bg-ds-surface shadow-ds outline-none"
      >
        <div className="flex items-center justify-between border-b-[0.5px] border-ds-border px-4 py-3">
          <h2 id="crop-dialog-title" className="text-base font-bold text-ds-text-strong">
            画像の切り取り
          </h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            aria-label="閉じる"
            className="flex h-8 w-8 items-center justify-center rounded-ds-full text-ds-text-muted hover:bg-ds-surface-hover hover:text-ds-text disabled:opacity-50"
          >
            ×
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {loadError ? (
            <p className="py-10 text-center text-sm text-ds-danger-text">
              画像を読み込めませんでした。PNGまたはJPEGの画像を選択してください。
            </p>
          ) : !image ? (
            <div className="flex justify-center py-12">
              <Spinner size="lg" />
            </div>
          ) : (
            <div className="space-y-4">
              <Tabs
                items={[
                  { value: 'icon', label: 'ロゴ・アイコン（正方形）' },
                  { value: 'og', label: 'OGP（1200×630）' },
                ]}
                value={preset}
                onChange={setPreset}
                variant="segmented"
                ariaLabel="切り取り比率"
              />

              <div className="flex justify-center">
                <div
                  ref={viewportRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className={cn(
                    'relative w-full max-w-[320px] cursor-grab touch-none select-none overflow-hidden rounded-ds-md border-[0.5px] border-ds-border bg-ds-surface-active active:cursor-grabbing',
                    preset === 'icon' && 'max-w-[260px]',
                  )}
                  style={{
                    aspectRatio: preset === 'icon' ? '1 / 1' : `${OG_WIDTH} / ${OG_HEIGHT}`,
                  }}
                >
                  <img
                    src={image.element.src}
                    alt=""
                    draggable={false}
                    className="pointer-events-none absolute max-w-none select-none"
                    style={imageStyle}
                  />
                  <div className="pointer-events-none absolute inset-0 rounded-ds-md ring-1 ring-inset ring-black/10" />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-ds-text-muted">
                  <label htmlFor="crop-zoom">拡大</label>
                  <span>{Math.round(state.zoom * 100)}%</span>
                </div>
                <input
                  id="crop-zoom"
                  type="range"
                  min={1}
                  max={MAX_ZOOM}
                  step={0.01}
                  value={state.zoom}
                  onChange={(e) => updateCrop({ zoom: Number(e.target.value) })}
                  className="w-full accent-ds-accent"
                />
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" onClick={resetCrop}>
                    位置を戻す
                  </Button>
                </div>
              </div>

              <p className="text-xs text-ds-text-muted">
                {preset === 'icon'
                  ? '正方形に切り取られます。丸や角丸で表示されても欠けないよう、余白を入れると安全です。'
                  : 'リンク共有時に表示される画像です。ドラッグと拡大で位置を調整してください。'}
              </p>
              {error && <p className="text-xs text-ds-danger-text">{error}</p>}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t-[0.5px] border-ds-border px-4 py-3">
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            キャンセル
          </Button>
          <Button variant="primary" onClick={handleApply} disabled={!image || saving}>
            {saving ? '処理中...' : 'この範囲に決定'}
          </Button>
        </div>
      </div>
    </div>
  );
}
