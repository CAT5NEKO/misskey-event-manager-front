import { useEffect, useState } from 'react';
import { api } from '@shared/api/client';
import { Info, PageHeader, Panel, Spinner, useAlert } from '@design-system/index';
import { ContactUrlAllowlistSection } from '../components/ContactUrlAllowlistSection';
import { CONTACT_URL_SETTING_KEYS, parseStoredAllowedHosts } from '../lib/contactUrlSettings';

export function ContactUrlSettingsPage() {
  const [restrict, setRestrict] = useState(false);
  const [hosts, setHosts] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const alert = useAlert();

  useEffect(() => {
    let active = true;
    api<Record<string, unknown>>('/admin/settings')
      .then((data) => {
        if (!active) return;
        setRestrict(
          data[CONTACT_URL_SETTING_KEYS.RESTRICT] === true ||
            data[CONTACT_URL_SETTING_KEYS.RESTRICT] === 'true',
        );
        setHosts(parseStoredAllowedHosts(data[CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS]));
        setLoadFailed(false);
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

  const save = async (payload: Record<string, unknown>) => {
    await api('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  };

  const showSaveError = async (err: unknown, fallback: string) => {
    await alert({
      title: 'エラー',
      message: err instanceof Error ? err.message : fallback,
      tone: 'danger',
    });
  };

  const handleRestrictChange = async (checked: boolean) => {
    if (checked && hosts.length === 0) {
      await alert({
        title: 'エラー',
        message: '許可リストを有効にする場合は1件以上登録してください',
        tone: 'danger',
      });
      return;
    }
    setSaving(true);
    try {
      await save({ [CONTACT_URL_SETTING_KEYS.RESTRICT]: checked });
      setRestrict(checked);
    } catch (err) {
      await showSaveError(err, '設定の保存に失敗しました');
    } finally {
      setSaving(false);
    }
  };

  const handleAddHost = async (host: string): Promise<boolean> => {
    const next = [...hosts, host];
    setSaving(true);
    try {
      await save({ [CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS]: next });
      setHosts(next);
      return true;
    } catch (err) {
      await showSaveError(err, '許可ホストの追加に失敗しました');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHost = async (host: string) => {
    const next = hosts.filter((value) => value !== host);
    if (restrict && next.length === 0) {
      await alert({
        title: 'エラー',
        message: '許可リストを有効中は最後の1件を削除できません',
        tone: 'danger',
      });
      return;
    }
    setSaving(true);
    try {
      await save({ [CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS]: next });
      setHosts(next);
    } catch (err) {
      await showSaveError(err, '許可ホストの削除に失敗しました');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="pb-24 md:pb-0">
        <PageHeader title="連絡ツールURL" />
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      </div>
    );
  }

  return (
    <div className="pb-24 md:pb-0">
      <PageHeader title="連絡ツールURL" />

      {loadFailed && (
        <div className="mb-4">
          <Info tone="danger">設定の読み込みに失敗しました。ページを再読み込みしてください。</Info>
        </div>
      )}

      <Panel className="p-5 sm:p-6">
        <ContactUrlAllowlistSection
          restrict={restrict}
          hosts={hosts}
          onRestrictChange={handleRestrictChange}
          onAddHost={handleAddHost}
          onDeleteHost={handleDeleteHost}
          disabled={saving || loadFailed}
        />
      </Panel>
    </div>
  );
}
