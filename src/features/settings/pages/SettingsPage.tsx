import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@features/auth/hooks/useAuth';
import { ApiError, api } from '@shared/api/client';
import type { MisskeyProfileBio } from '@shared/types';
import {
  getMisskeyProfileBio,
  getProfileSettings,
  updateProfileSettings,
} from '@features/settings/lib/settingsApi';
import { PROFILE_BIO_MAX_LENGTH, countProfileBioChars } from '@features/settings/lib/profileBio';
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

const MISSKEY_PROFILE_HINT_ID = 'misskey-profile-bio-hint';
const MISSKEY_PROFILE_FETCH_MESSAGE = 'Misskeyのプロフィールを取得できませんでした';

type MisskeyProfileBioState =
  | { status: 'loading' }
  | { status: 'ready'; bio: string }
  | { status: 'empty' }
  | { status: 'error'; message: string };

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
  const [misskeyBioState, setMisskeyBioState] = useState<MisskeyProfileBioState>({
    status: 'loading',
  });
  const [misskeyBioApplied, setMisskeyBioApplied] = useState(false);
  const [bioEdited, setBioEdited] = useState(false);
  const misskeyBioRequestRef = useRef<{
    userId: string;
    promise: Promise<MisskeyProfileBio>;
  } | null>(null);

  useEffect(() => {
    api<{ allow_self_delete: boolean }>('/app/config')
      .then((r) => setAllowSelfDelete(r.allow_self_delete))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;
    let active = true;
    setProfileLoading(true);
    setProfileLoadError(false);
    setProfileMessage(null);
    setBioEdited(false);
    setMisskeyBioApplied(false);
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
  }, [user?.id]);

  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;
    let active = true;
    setMisskeyBioState({ status: 'loading' });
    let request = misskeyBioRequestRef.current;
    if (!request || request.userId !== userId) {
      request = { userId, promise: getMisskeyProfileBio() };
      misskeyBioRequestRef.current = request;
    }
    request.promise
      .then((result) => {
        if (!active) return;
        const bio = typeof result.bio === 'string' ? result.bio : '';
        setMisskeyBioState(bio.trim() === '' ? { status: 'empty' } : { status: 'ready', bio });
      })
      .catch((err: unknown) => {
        if (!active) return;
        const message =
          err instanceof ApiError && (err.status === 429 || err.status === 502)
            ? err.message
            : MISSKEY_PROFILE_FETCH_MESSAGE;
        setMisskeyBioState({ status: 'error', message });
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const profileBioCount = countProfileBioChars(profileBio);
  const profileBioTooLong = profileBioCount > PROFILE_BIO_MAX_LENGTH;
  const profileBioTooLongMessage = `自己紹介文は${PROFILE_BIO_MAX_LENGTH}文字以内で入力してください`;
  const profileBioEmpty = profileBio.trim() === '';

  let misskeyImportDisabledReason: string | null = null;
  if (misskeyBioState.status === 'loading') {
    misskeyImportDisabledReason = 'Misskeyのプロフィールを確認中...';
  } else if (misskeyBioState.status === 'empty') {
    misskeyImportDisabledReason = 'Misskeyのプロフィールに自己紹介文が設定されていません';
  } else if (misskeyBioState.status === 'error') {
    misskeyImportDisabledReason = misskeyBioState.message;
  } else if (misskeyBioApplied && !profileBioEmpty) {
    misskeyImportDisabledReason = 'すでに反映済みです。内容を確認して保存してください';
  } else if (bioEdited && !profileBioEmpty) {
    misskeyImportDisabledReason = '自己紹介文を編集したため、Misskeyのプロフィールは反映できません';
  } else if (profileLoading) {
    misskeyImportDisabledReason = 'プロフィール設定を読み込み中...';
  } else if (savingProfile) {
    misskeyImportDisabledReason = 'プロフィールを保存中...';
  }

  const handleImportMisskeyProfile = () => {
    if (misskeyBioState.status !== 'ready' || misskeyImportDisabledReason) return;
    setProfileBio(misskeyBioState.bio);
    setMisskeyBioApplied(true);
    setProfileMessage('Misskeyのプロフィールを反映しました。内容を確認して保存してください');
  };

  const handleProfileSave = async () => {
    if (profileBioTooLong) {
      await alert({
        title: 'エラー',
        message: profileBioTooLongMessage,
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
                    setBioEdited(true);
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
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span title={misskeyImportDisabledReason ?? undefined} className="inline-flex">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="disabled:pointer-events-none"
                      onClick={handleImportMisskeyProfile}
                      disabled={misskeyImportDisabledReason !== null}
                      aria-describedby={MISSKEY_PROFILE_HINT_ID}
                    >
                      Misskeyのプロフィールを反映
                    </Button>
                  </span>
                  <span
                    id={MISSKEY_PROFILE_HINT_ID}
                    className="min-w-0 break-words text-xs text-ds-text-muted"
                  >
                    {misskeyImportDisabledReason ??
                      `@${user.misskey_username}@${user.misskey_host} の自己紹介文を入力欄に反映します`}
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
