import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Field, Info, Input, Panel, Spinner, useAlert } from '@design-system/index';
import { api, apiAssetUrl } from '@shared/api/client';
import { refreshAppName } from '@shared/hooks/useAppName';
import { applyBrandingSnapshot } from '@shared/hooks/useBranding';
import {
  DEFAULT_ACCENT_COLOR,
  accentContrastWithSurface,
  applyThemeToDocument,
  deriveTheme,
  hasLowSurfaceContrast,
  isValidAccentColor,
  normalizeAccentColor,
} from '@shared/lib/brandingColor';
import { validateAppName } from '../lib/appName';
import { BrandingImageCropDialog, type CroppedBrandingImages } from './BrandingImageCropDialog';

interface AdminBranding {
  app_name: string;
  accent_color: string;
  has_custom_image: boolean;
  version: string;
  icon_url: string;
  og_image_url: string;
}

interface PendingImages {
  icon: Blob;
  ogImage: Blob;
  iconPreview: string;
  ogPreview: string;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function BrandingSettingsSection() {
  const alert = useAlert();
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [appName, setAppName] = useState('');
  const [accentColor, setAccentColor] = useState(DEFAULT_ACCENT_COLOR);
  const [hexInput, setHexInput] = useState(DEFAULT_ACCENT_COLOR);
  const [savedHasCustom, setSavedHasCustom] = useState(false);
  const [currentIconUrl, setCurrentIconUrl] = useState(() => apiAssetUrl('/branding/icon'));
  const [currentOgUrl, setCurrentOgUrl] = useState(() => apiAssetUrl('/branding/og-image'));
  const [pending, setPending] = useState<PendingImages | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const savedAccentRef = useRef(DEFAULT_ACCENT_COLOR);
  const pendingRef = useRef<PendingImages | null>(null);

  const normalizedHex = normalizeAccentColor(hexInput);
  const hexError = isValidAccentColor(hexInput)
    ? ''
    : 'カラーコードは #RRGGBB 形式で入力してください';
  const appNameError = validateAppName(appName);
  const lowContrast = isValidAccentColor(hexInput) && hasLowSurfaceContrast(accentColor);

  const previewIconUrl =
    pending?.iconPreview ??
    (removeImage ? apiAssetUrl('/branding/icon?default=1') : currentIconUrl);
  const previewOgUrl =
    pending?.ogPreview ??
    (removeImage ? apiAssetUrl('/branding/og-image?default=1') : currentOgUrl);
  const showingUploadedPreview = Boolean(pending);

  useEffect(() => {
    let active = true;
    api<AdminBranding>('/admin/branding')
      .then((data) => {
        if (!active) return;
        setAppName(data.app_name);
        setAccentColor(data.accent_color);
        setHexInput(data.accent_color);
        savedAccentRef.current = data.accent_color;
        setSavedHasCustom(data.has_custom_image);
        setCurrentIconUrl(apiAssetUrl(data.icon_url));
        setCurrentOgUrl(apiAssetUrl(data.og_image_url));
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isValidAccentColor(accentColor)) {
      applyThemeToDocument(deriveTheme(accentColor));
    }
  }, [accentColor]);

  useEffect(() => {
    return () => {
      applyThemeToDocument(deriveTheme(savedAccentRef.current));
      if (pendingRef.current) {
        URL.revokeObjectURL(pendingRef.current.iconPreview);
        URL.revokeObjectURL(pendingRef.current.ogPreview);
      }
    };
  }, []);

  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  const accentPreview = useMemo(() => deriveTheme(accentColor), [accentColor]);

  const handleHexChange = (value: string) => {
    setHexInput(value);
    const normalized = normalizeAccentColor(value);
    if (normalized) setAccentColor(normalized);
  };

  const handleColorPicker = (value: string) => {
    const normalized = normalizeAccentColor(value) ?? DEFAULT_ACCENT_COLOR;
    setHexInput(normalized);
    setAccentColor(normalized);
  };

  const handleFileChange = (file: File | null) => {
    setFileError('');
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      setFileError('PNGまたはJPEGの画像を選択してください');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setFileError('画像は5MB以内で選択してください');
      return;
    }
    setCropFile(file);
  };

  const handleCropApply = (images: CroppedBrandingImages) => {
    if (pending) {
      URL.revokeObjectURL(pending.iconPreview);
      URL.revokeObjectURL(pending.ogPreview);
    }
    const next: PendingImages = {
      icon: images.icon,
      ogImage: images.ogImage,
      iconPreview: URL.createObjectURL(images.icon),
      ogPreview: URL.createObjectURL(images.ogImage),
    };
    setPending(next);
    pendingRef.current = next;
    setRemoveImage(false);
    setCropFile(null);
  };

  const handleRemoveImage = () => {
    if (pending) {
      URL.revokeObjectURL(pending.iconPreview);
      URL.revokeObjectURL(pending.ogPreview);
      setPending(null);
      pendingRef.current = null;
      return;
    }
    if (savedHasCustom) {
      setRemoveImage(true);
    }
  };

  const handleSave = async () => {
    if (appNameError || hexError || loadFailed || !normalizedHex) return;
    setSaving(true);
    try {
      const form = new FormData();
      form.append('app_name', appName.trim());
      form.append('accent_color', normalizedHex);
      if (pending) {
        form.append('icon', pending.icon, 'branding-icon.png');
        form.append('og_image', pending.ogImage, 'branding-og.jpg');
      } else if (removeImage) {
        form.append('remove_image', '1');
      }
      const res = await api<AdminBranding>('/admin/branding', { method: 'PUT', body: form });
      if (pending) {
        URL.revokeObjectURL(pending.iconPreview);
        URL.revokeObjectURL(pending.ogPreview);
      }
      setPending(null);
      pendingRef.current = null;
      setRemoveImage(false);
      setAppName(res.app_name);
      setAccentColor(res.accent_color);
      setHexInput(res.accent_color);
      savedAccentRef.current = res.accent_color;
      setSavedHasCustom(res.has_custom_image);
      setCurrentIconUrl(apiAssetUrl(res.icon_url));
      setCurrentOgUrl(apiAssetUrl(res.og_image_url));
      applyBrandingSnapshot({
        accentColor: res.accent_color,
        logoUrl: res.has_custom_image ? apiAssetUrl(res.icon_url) : null,
        hasCustomImage: res.has_custom_image,
      });
      await refreshAppName();
      await alert({ title: '成功', message: 'ブランディング設定を保存しました', tone: 'success' });
    } catch (err) {
      await alert({
        title: 'エラー',
        message: err instanceof Error ? err.message : '設定の保存に失敗しました',
        tone: 'danger',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const hasImage = Boolean(pending) || (savedHasCustom && !removeImage);

  return (
    <div className="space-y-4">
      {loadFailed && (
        <Info tone="danger">
          設定の読み込みに失敗しました。ページを再読み込みしてから保存してください。
        </Info>
      )}

      <Panel className="p-5 sm:p-6">
        <div className="space-y-6">
          <Field label="インスタンス名" htmlFor="branding-app-name" required error={appNameError}>
            <Input
              id="branding-app-name"
              type="text"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              aria-invalid={Boolean(appNameError)}
            />
          </Field>

          <div className="space-y-3">
            <Field label="アクセントカラー" htmlFor="branding-accent-hex" error={hexError}>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="color"
                  aria-label="アクセントカラーを選択"
                  value={accentColor}
                  onChange={(e) => handleColorPicker(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded-ds-md border-[0.5px] border-ds-border bg-ds-surface p-1"
                />
                <div className="w-32 shrink-0">
                  <Input
                    id="branding-accent-hex"
                    type="text"
                    value={hexInput}
                    onChange={(e) => handleHexChange(e.target.value)}
                    aria-invalid={Boolean(hexError)}
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleColorPicker(DEFAULT_ACCENT_COLOR)}
                >
                  既定色に戻す
                </Button>
              </div>
            </Field>
            {lowContrast && (
              <Info tone="warning">
                背景に対してボタンの色が薄く、境界が見えにくい色です。主ボタンには自動で枠線を付けます。
              </Info>
            )}
            <div className="flex flex-wrap items-center gap-3 rounded-ds-md border-[0.5px] border-ds-border bg-ds-bg px-4 py-3">
              <Button variant="primary" size="sm">
                保存
              </Button>
              <Button variant="secondary" size="sm">
                キャンセル
              </Button>
              <span className="text-xs font-medium" style={{ color: accentPreview.accentText }}>
                リンク色のプレビュー
              </span>
              <span className="text-xs text-ds-text-muted">
                背景とのコントラスト {accentContrastWithSurface(accentColor).toFixed(2)}:1
              </span>
            </div>
          </div>

          <div className="space-y-3 border-t-[0.5px] border-ds-border pt-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="text-sm font-medium text-ds-text">ブランド画像</p>
              <p className="text-xs text-ds-text-muted">1枚の画像から共通生成</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)]">
              <div className="space-y-1.5">
                <p className="whitespace-nowrap text-xs text-ds-text-muted">
                  ロゴ・favicon・通知アイコン
                </p>
                <div className="flex aspect-square w-full max-w-[120px] items-center justify-center overflow-hidden rounded-ds-lg border-[0.5px] border-ds-border bg-ds-bg p-2.5 sm:max-w-[140px]">
                  <img
                    src={previewIconUrl}
                    alt="ロゴ・アイコンのプレビュー"
                    className="h-full w-full rounded-ds-md object-contain"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs text-ds-text-muted">OGP</p>
                <div className="aspect-[1200/630] w-full max-w-[320px] overflow-hidden rounded-ds-lg border-[0.5px] border-ds-border bg-ds-bg">
                  <img
                    src={previewOgUrl}
                    alt="OGP画像のプレビュー"
                    className="h-full w-full object-cover"
                  />
                </div>
                {showingUploadedPreview && (
                  <p className="text-xs text-ds-text-muted">保存前のプレビューを表示しています</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(e) => {
                  handleFileChange(e.target.files?.[0] ?? null);
                  e.target.value = '';
                }}
              />
              <Button
                variant="secondary"
                onClick={() => fileInputRef.current?.click()}
                disabled={saving}
              >
                画像を選択
              </Button>
              {pending && (
                <Button
                  variant="secondary"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={saving}
                >
                  選び直す
                </Button>
              )}
              {removeImage ? (
                <Button variant="ghost" onClick={() => setRemoveImage(false)} disabled={saving}>
                  削除を取り消す
                </Button>
              ) : (
                hasImage && (
                  <Button variant="danger-ghost" onClick={handleRemoveImage} disabled={saving}>
                    画像を削除
                  </Button>
                )
              )}
              {removeImage && (
                <span className="text-xs text-ds-text-muted">保存すると既定の画像に戻ります</span>
              )}
            </div>
            {fileError && <p className="text-xs text-ds-danger-text">{fileError}</p>}
            <p className="text-xs text-ds-text-muted">
              PNG・JPEG、5MB以内。切り取り直す場合は元画像を選択し直してください。
            </p>
          </div>

          <div className="pt-2">
            <Button
              variant="primary"
              disabled={saving || loadFailed || Boolean(appNameError) || Boolean(hexError)}
              onClick={handleSave}
            >
              {saving ? '保存中...' : 'ブランディングを保存'}
            </Button>
          </div>
        </div>
      </Panel>

      {cropFile && (
        <BrandingImageCropDialog
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onApply={handleCropApply}
        />
      )}
    </div>
  );
}
