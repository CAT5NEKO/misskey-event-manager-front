import { useEffect, useState } from 'react';
import { api } from '@shared/api/client';
import { isContactUrlSettingKey } from '../lib/contactUrlSettings';
import {
  Button,
  Field,
  Info,
  Input,
  PageHeader,
  Panel,
  Spinner,
  Switch,
  Tabs,
  useAlert,
} from '@design-system/index';
import { BrandingSettingsSection } from '../components/BrandingSettingsSection';

type SettingsTab = 'system' | 'branding';

const BRANDING_SETTING_KEYS = new Set(['app.name', 'theme.accent_color']);

export function AdminSettingsPage() {
  const [tab, setTab] = useState<SettingsTab>('system');
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const alert = useAlert();

  useEffect(() => {
    let active = true;
    api<Record<string, unknown>>('/admin/settings')
      .then((data) => {
        if (!active) return;
        const parsed: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(data)) {
          if (isContactUrlSettingKey(key) || BRANDING_SETTING_KEYS.has(key)) continue;
          try {
            parsed[key] = typeof val === 'string' ? JSON.parse(val) : val;
          } catch {
            parsed[key] = val;
          }
        }
        setSettings(parsed);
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

  const handleSave = async () => {
    if (loadFailed) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(settings)) {
        if (isContactUrlSettingKey(key) || BRANDING_SETTING_KEYS.has(key)) continue;
        if (key === 'notification.default_timing') {
          payload[key] =
            typeof val === 'string'
              ? val
                  .split(',')
                  .map((s) => parseInt(s.trim(), 10))
                  .filter((n) => !isNaN(n))
              : val;
        } else if (key === 'events.max_per_user') {
          payload[key] = typeof val === 'string' ? parseInt(val, 10) || 0 : Number(val) || 0;
        } else {
          payload[key] = val;
        }
      }
      await api('/admin/settings', { method: 'PUT', body: JSON.stringify(payload) });
      await alert({ title: '成功', message: '設定を保存しました', tone: 'success' });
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

  const updateSetting = (key: string, value: unknown) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const defaultTimingValue = Array.isArray(settings['notification.default_timing'])
    ? (settings['notification.default_timing'] as number[]).join(',')
    : String(settings['notification.default_timing'] || '');

  const maxEventsValue =
    settings['events.max_per_user'] !== undefined && settings['events.max_per_user'] !== null
      ? String(settings['events.max_per_user'])
      : '0';

  return (
    <div>
      <PageHeader title="システム設定" />
      <Tabs
        items={[
          { value: 'system', label: 'システム' },
          { value: 'branding', label: 'ブランディング' },
        ]}
        value={tab}
        onChange={setTab}
        className="mb-4"
        ariaLabel="設定の種類"
      />

      {tab === 'branding' ? (
        <BrandingSettingsSection />
      ) : loading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : (
        <div>
          {loadFailed && (
            <div className="mb-4">
              <Info tone="danger">
                設定の読み込みに失敗しました。ページを再読み込みしてから保存してください。
              </Info>
            </div>
          )}

          <Panel className="p-5 sm:p-6">
            <div className="space-y-6">
              <Field
                label="デフォルト通知タイミング"
                hint="期限前の分数をカンマ区切りで入力 (例: 60,1440)"
              >
                <Input
                  type="text"
                  value={defaultTimingValue}
                  onChange={(e) => updateSetting('notification.default_timing', e.target.value)}
                />
              </Field>

              <Field label="最大イベント数" hint="0 = 無制限">
                <Input
                  type="number"
                  min="0"
                  value={maxEventsValue}
                  onChange={(e) => updateSetting('events.max_per_user', e.target.value)}
                />
              </Field>

              <div className="border-t-[0.5px] border-ds-border pt-4">
                <Switch
                  checked={Boolean(settings['users.allow_self_delete'])}
                  onChange={(checked) => updateSetting('users.allow_self_delete', checked)}
                  label="ユーザー自身のアカウント削除を許可"
                />
              </div>

              <div className="pt-2">
                <Button variant="primary" disabled={saving || loadFailed} onClick={handleSave}>
                  {saving ? '保存中...' : '設定を保存'}
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
