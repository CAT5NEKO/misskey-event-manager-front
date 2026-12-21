import { useEffect, useState } from 'react';
import { api } from '@shared/api/client';
import { ContactUrlAllowlistSection } from '../components/ContactUrlAllowlistSection';
import { CONTACT_URL_SETTING_KEYS, parseStoredAllowedHosts } from '../lib/contactUrlSettings';
import {
  Button,
  Field,
  Info,
  Input,
  PageHeader,
  Panel,
  Spinner,
  Switch,
  useAlert,
} from '@design-system/index';

export function AdminSettingsPage() {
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
          if (key === 'app.name') {
            parsed[key] = typeof val === 'string' ? val : String(val ?? '');
            continue;
          }
          if (key === CONTACT_URL_SETTING_KEYS.RESTRICT) {
            parsed[key] = val === true || val === 'true';
            continue;
          }
          if (key === CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS) {
            parsed[key] = parseStoredAllowedHosts(val);
            continue;
          }
          try {
            parsed[key] = typeof val === 'string' ? JSON.parse(val) : val;
          } catch {
            parsed[key] = val;
          }
        }
        parsed[CONTACT_URL_SETTING_KEYS.RESTRICT] =
          parsed[CONTACT_URL_SETTING_KEYS.RESTRICT] === true;
        parsed[CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS] = parseStoredAllowedHosts(
          parsed[CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS],
        );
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
    const restrict = settings[CONTACT_URL_SETTING_KEYS.RESTRICT] === true;
    const allowedHosts = parseStoredAllowedHosts(settings[CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS]);
    if (restrict && allowedHosts.length === 0) {
      await alert({
        title: 'エラー',
        message: '許可リストを有効にする場合は1件以上登録してください',
        tone: 'danger',
      });
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(settings)) {
        if (key === 'app.name') {
          payload[key] = typeof val === 'string' ? val : String(val ?? '');
        } else if (key === 'notification.default_timing') {
          payload[key] =
            typeof val === 'string'
              ? val
                  .split(',')
                  .map((s) => parseInt(s.trim(), 10))
                  .filter((n) => !isNaN(n))
              : val;
        } else if (key === 'events.max_per_user') {
          payload[key] = typeof val === 'string' ? parseInt(val, 10) || 0 : Number(val) || 0;
        } else if (key === CONTACT_URL_SETTING_KEYS.RESTRICT) {
          payload[key] = restrict;
        } else if (key === CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS) {
          payload[key] = allowedHosts;
        } else {
          payload[key] = val;
        }
      }
      await api('/admin/settings', { method: 'PUT', body: JSON.stringify(payload) });
      await alert({
        title: '成功',
        message: '設定を保存しました',
        tone: 'success',
      });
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

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const defaultTimingValue = Array.isArray(settings['notification.default_timing'])
    ? (settings['notification.default_timing'] as number[]).join(',')
    : String(settings['notification.default_timing'] || '');

  const maxEventsValue =
    settings['events.max_per_user'] !== undefined && settings['events.max_per_user'] !== null
      ? String(settings['events.max_per_user'])
      : '0';
  const restrictContactUrls = settings[CONTACT_URL_SETTING_KEYS.RESTRICT] === true;
  const allowedContactHosts = parseStoredAllowedHosts(
    settings[CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS],
  );
  const contactUrlInvalid = restrictContactUrls && allowedContactHosts.length === 0;

  return (
    <div>
      <PageHeader title="システム設定" />

      {loadFailed && (
        <div className="mb-4">
          <Info tone="danger">
            設定の読み込みに失敗しました。ページを再読み込みしてから保存してください。
          </Info>
        </div>
      )}

      <Panel className="p-5 sm:p-6">
        <div className="space-y-6">
          <Field label="アプリ名">
            <Input
              type="text"
              value={String(settings['app.name'] || '')}
              onChange={(e) => updateSetting('app.name', e.target.value)}
            />
          </Field>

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

          <ContactUrlAllowlistSection
            restrict={restrictContactUrls}
            hosts={allowedContactHosts}
            onRestrictChange={(checked) =>
              updateSetting(CONTACT_URL_SETTING_KEYS.RESTRICT, checked)
            }
            onHostsChange={(hosts) => updateSetting(CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS, hosts)}
            disabled={loadFailed}
          />

          <div className="pt-2">
            <Button
              variant="primary"
              disabled={saving || loadFailed || contactUrlInvalid}
              onClick={handleSave}
            >
              {saving ? '保存中...' : '設定を保存'}
            </Button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
