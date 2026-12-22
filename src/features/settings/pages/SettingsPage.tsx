import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@features/auth/hooks/useAuth';
import { api } from '@shared/api/client';
import {
  getProfileSettings,
  updateProfileSettings,
} from '@features/settings/lib/settingsApi';
import {
  PROFILE_BIO_MAX_LENGTH,
  countProfileBioChars,
} from '@features/settings/lib/profileBio';
import {
  Badge,
  Button,
  ButtonLink,
  Info,
  PageContainer,
  PageHeader,
  Panel,
  Switch,
  Textarea,
  useAlert,
  useConfirm,
} from '@design-system/index';

export function SettingsPage() {
  const {
    user,
    sessions,
    activeIndex,
    switchAccount,
    logout,
    deleteAccount,
    updateNotificationSettings,
  } = useAuth();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const alert = useAlert();

  const [deleting, setDeleting] = useState(false);
  const [savingNotificationSetting, setSavingNotificationSetting] = useState(false);
  const [allowSelfDelete, setAllowSelfDelete] = useState(true);
  const [profileBio, setProfileBio] = useState('');
  const [hidePastEvents, setHidePastEvents] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileLoadError, setProfileLoadError] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

  useEffect(() => {
    api<{ allow_self_delete: boolean }>('/app/config')
      .then((r) => setAllowSelfDelete(r.allow_self_delete))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    getProfileSettings()
      .then((settings) => {
        if (!active) return;
        setProfileBio(settings.bio);
        setHidePastEvents(settings.hide_past_events);
      })
      .catch(() => {
        if (active) setProfileLoadError(true);
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const profileBioCount = countProfileBioChars(profileBio);
  const profileBioTooLong = profileBioCount > PROFILE_BIO_MAX_LENGTH;

  const handleProfileSave = async () => {
    if (profileBioTooLong) {
      await alert({
        title: 'エラー',
        message: '自己紹介文は200文字以内で入力してください',
        tone: 'danger',
      });
      return;
    }
    setSavingProfile(true);
    setProfileMessage(null);
    try {
      const updated = await updateProfileSettings(profileBio, hidePastEvents);
      setProfileBio(updated.bio);
      setHidePastEvents(updated.hide_past_events);
      setProfileMessage('プロフィールを保存しました');
    } catch (err) {
      await alert({
        title: 'エラー',
        message: err instanceof Error ? err.message : 'プロフィールの保存に失敗しました',
        tone: 'danger',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    if (sessions.length <= 1) navigate('/login');
  };

  const handleNotificationSettingChange = async (checked: boolean) => {
    setSavingNotificationSetting(true);
    try {
      await updateNotificationSettings(checked);
    } catch {
      await alert({
        title: 'エラー',
        message: '通知設定の更新に失敗しました',
        tone: 'danger',
      });
    } finally {
      setSavingNotificationSetting(false);
    }
  };

  const handleDelete = async () => {
    const firstConfirm = await confirm({
      title: 'アカウント削除',
      message:
        '本当にアカウントを削除しますか？すべてのデータが完全に削除されます。この操作は取り消せません。',
      danger: true,
      confirmLabel: '削除する',
    });
    if (!firstConfirm) return;

    const secondConfirm = await confirm({
      title: '最終確認',
      message: '確認のため、もう一度「削除する」を押してください。',
      danger: true,
      confirmLabel: '完全に削除する',
    });
    if (!secondConfirm) return;

    setDeleting(true);
    try {
      await deleteAccount();
      if (sessions.length <= 1) navigate('/login');
    } catch {
      setDeleting(false);
      await alert({
        title: 'エラー',
        message: '削除に失敗しました',
        tone: 'danger',
      });
    }
  };

  if (!user) return null;
  const canDelete = allowSelfDelete && !user.is_admin;

  return (
    <PageContainer>
      <PageHeader title="アカウント設定" />

      <div className="space-y-4">
        {sessions.length > 1 && (
          <Panel className="p-5 sm:p-6">
            <h2 className="text-sm font-bold text-ds-text">アカウント一覧</h2>
            <div className="mt-3 space-y-1">
              {sessions.map((s, i) => (
                <button
                  key={s.userId}
                  type="button"
                  onClick={() => switchAccount(i).then(() => navigate('/'))}
                  className={`flex w-full items-center gap-2.5 rounded-ds-md px-3 py-2 text-left text-sm transition-colors ${
                    i === activeIndex
                      ? 'bg-ds-surface-hover font-medium text-ds-text-strong'
                      : 'text-ds-text hover:bg-ds-surface-hover'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-ds-full ${
                      i === activeIndex ? 'bg-ds-accent' : 'bg-ds-border-strong'
                    }`}
                  />
                  <span className="truncate">{s.name}</span>
                  <span className="truncate text-xs text-ds-text-muted">
                    @{s.username}@{s.host}
                  </span>
                  {i === activeIndex && (
                    <Badge tone="success" className="ml-auto">
                      現在
                    </Badge>
                  )}
                </button>
              ))}
            </div>
          </Panel>
        )}

        <Panel className="p-5 sm:p-6">
          <dl className="space-y-4">
            <div>
              <dt className="text-xs font-medium text-ds-text-muted">ユーザー名</dt>
              <dd className="mt-0.5 text-sm font-medium text-ds-text">{user.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ds-text-muted">Misskeyサーバー</dt>
              <dd className="mt-0.5 text-sm font-medium text-ds-text">{user.misskey_host}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ds-text-muted">Misskeyユーザー</dt>
              <dd className="mt-0.5 text-sm font-medium text-ds-text">@{user.misskey_username}</dd>
            </div>
            {user.is_admin && (
              <div>
                <dt className="text-xs font-medium text-ds-text-muted">ロール</dt>
                <dd className="mt-1">
                  <Badge tone="warning">管理者</Badge>
                </dd>
              </div>
            )}
          </dl>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <h2 className="text-sm font-bold text-ds-text">プロフィール</h2>
          <p className="mt-1 text-xs text-ds-text-muted">
            自己紹介文はログイン済みの全ユーザーに表示されます。
          </p>
          {profileLoadError ? (
            <Info tone="danger" className="mt-3">
              プロフィール設定の読み込みに失敗しました。
            </Info>
          ) : (
            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="profile-bio"
                  className="mb-1.5 block text-sm font-medium text-ds-text"
                >
                  自己紹介文
                </label>
                <Textarea
                  id="profile-bio"
                  value={profileBio}
                  onChange={(e) => {
                    setProfileBio(e.target.value);
                    setProfileMessage(null);
                  }}
                  disabled={profileLoading || savingProfile}
                  rows={4}
                  aria-invalid={profileBioTooLong}
                  placeholder="好きなことや参加予定など"
                />
                <div className="mt-1 flex justify-end">
                  <span
                    className={`text-xs ${
                      profileBioTooLong ? 'text-ds-danger-text' : 'text-ds-text-muted'
                    }`}
                  >
                    {profileBioCount} / {PROFILE_BIO_MAX_LENGTH}
                  </span>
                </div>
              </div>
              <Switch
                id="hide-past-events"
                checked={hidePastEvents}
                onChange={(checked) => {
                  setHidePastEvents(checked);
                  setProfileMessage(null);
                }}
                disabled={profileLoading || savingProfile}
                label="過去のイベントを公開しない"
                description="オンにすると、プロフィールに過去のイベントが表示されなくなります。リンク共有専用のイベントは常に表示されません。"
              />
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="primary"
                  onClick={handleProfileSave}
                  disabled={profileLoading || savingProfile}
                >
                  {savingProfile ? '保存中...' : 'プロフィールを保存'}
                </Button>
                {profileMessage && (
                  <span role="status" className="text-sm text-ds-success-text">
                    {profileMessage}
                  </span>
                )}
              </div>
            </div>
          )}
        </Panel>

        <Panel className="p-5 sm:p-6">
          <h2 className="text-sm font-bold text-ds-text">通知設定</h2>
          <div className="mt-3">
            <Switch
              id="notify-on-event-day"
              checked={user.notify_on_event_day}
              onChange={handleNotificationSettingChange}
              disabled={savingNotificationSetting}
              label="開催日当日の通知"
              description="イベントの開催日当日に一度だけ通知します。デフォルトはオフです。"
            />
          </div>
        </Panel>

        <div className="space-y-3">
          <ButtonLink to="/login?add=1" variant="secondary" fullWidth>
            アカウントを追加
          </ButtonLink>
          <Button variant="secondary" fullWidth onClick={handleLogout}>
            ログアウト
          </Button>
          {canDelete && (
            <div className="pt-2">
              <Button variant="danger" fullWidth disabled={deleting} onClick={handleDelete}>
                {deleting ? '削除中...' : 'アカウントを削除'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
