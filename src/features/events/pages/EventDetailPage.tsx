import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  IconArrowLeft,
  IconBan,
  IconCalendarEvent,
  IconCalendarPause,
  IconCheck,
  IconDots,
  IconEdit,
  IconExternalLink,
  IconLink,
  IconMapPin,
  IconNote,
  IconShare,
  IconTrash,
} from '@tabler/icons-react';
import { ApiError, api, apiBlob, eventOGPImageUrl } from '@shared/api/client';
import { EVENT_STATUS, PARTICIPANT_STATUS, SCHEDULE_MODE } from '@shared/constants';
import { useAuth } from '@features/auth/hooks/useAuth';
import { UserLink } from '@features/profile/components/UserLink';
import { usePageTitle } from '@shared/hooks/useAppName';
import type { AvailabilityMark, Event } from '@shared/types';
import {
  Badge,
  type BadgeTone,
  Button,
  ButtonLink,
  Info,
  Input,
  PageContainer,
  Panel,
  Spinner,
  useAlert,
  useConfirm,
} from '@design-system/index';
import { ActionMenu, type ActionMenuItem } from '../components/ActionMenu';
import { ScheduleAvailabilityTable } from '../components/ScheduleAvailabilityTable';
import { FinalizeDialog } from '../components/FinalizeDialog';
import { LoginPromptDialog } from '../components/LoginPromptDialog';
import { containsHttpUrl, externalHost, mapsSearchUrl, toExternalUrl } from '../lib/links';
import { buildMisskeyShareUrl, buildShareUrl } from '../lib/share';
import {
  formatCandidateDate,
  formatCandidateDateLong,
  formatDateOnly,
  getEventStatus,
  groupCandidateDatesByMonth,
  isEventExpired,
  nextMark,
  todayISODate,
} from '../lib/schedule';

function getParticipantStatus(status: string): { label: string; tone: BadgeTone } {
  if (status === PARTICIPANT_STATUS.ATTENDING) return { label: '参加', tone: 'success' };
  if (status === PARTICIPANT_STATUS.PENDING) return { label: '検討中', tone: 'warning' };
  if (status === PARTICIPANT_STATUS.DECLINED) return { label: '不参加', tone: 'danger' };
  return { label: status, tone: 'neutral' };
}

function formatDate(date: string | null) {
  if (!date) return null;
  return new Date(date).toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function timingLabel(min: number) {
  if (min >= 1440) return `${min / 1440}日前`;
  if (min >= 60) return `${min / 60}時間前`;
  return `${min}分前`;
}

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const confirm = useConfirm();
  const alert = useAlert();

  const showError = async (err: unknown, fallback: string) => {
    await alert({
      title: 'エラー',
      message: err instanceof Error ? err.message : fallback,
      tone: 'danger',
    });
  };

  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [showComment, setShowComment] = useState(false);
  const [comment, setComment] = useState('');
  const [savingComment, setSavingComment] = useState(false);
  const [copied, setCopied] = useState(false);
  const [ownMarks, setOwnMarks] = useState<AvailabilityMark[]>([]);
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [loadError, setLoadError] = useState<'login_required' | 'not_found' | null>(null);
  const [loginPromptOpen, setLoginPromptOpen] = useState(false);
  const [privateImageUrl, setPrivateImageUrl] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const savingMarksRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const fetchGenRef = useRef(0);
  const closeLoginPrompt = useCallback(() => setLoginPromptOpen(false), []);
  usePageTitle(event?.title ?? null);

  const fetchEvent = async () => {
    const gen = ++fetchGenRef.current;
    try {
      const e = await api<Event>(`/events/${id}`);
      if (!mountedRef.current || gen !== fetchGenRef.current) return;
      fetchSeqRef.current += 1;
      setLoadError(null);
      setEvent(e);
      const my = e.participants?.find((p) => p.user_id === user?.id);
      setComment(my?.comment || '');
      setShowComment(false);
      const base = Array((e.candidate_dates ?? []).length).fill('') as AvailabilityMark[];
      e.availability?.forEach((a) => {
        if (a.user_id === user?.id) {
          (a.marks ?? []).forEach((m, i) => {
            base[i] = m;
          });
        }
      });
      setOwnMarks(base);
    } catch (err) {
      if (!mountedRef.current || gen !== fetchGenRef.current) return;
      if (err instanceof ApiError && err.status === 401) {
        setLoadError('login_required');
        setEvent(null);
        return;
      }
      if (err instanceof ApiError && err.status === 404) {
        setLoadError('not_found');
        setEvent(null);
        return;
      }
      navigate('/');
    } finally {
      if (mountedRef.current && gen === fetchGenRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    setLoading(true);
    setLoadError(null);
    setEvent(null);
    fetchEvent();
    return () => {
      mountedRef.current = false;
    };
  }, [id, user?.id]);

  useEffect(() => {
    if (!event?.has_ogp_image || !event.login_required) {
      setPrivateImageUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    setPrivateImageUrl(null);
    apiBlob(`/events/${event.id}/image`)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setPrivateImageUrl(objectUrl);
      })
      .catch(() => {
        if (active) setPrivateImageUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [event?.id, event?.has_ogp_image, event?.login_required, event?.updated_at]);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(
        buildShareUrl(window.location.href, user?.misskey_host ?? null),
      );
      setCopied(true);
      setTimeout(() => {
        if (mountedRef.current) setCopied(false);
      }, 1500);
    } catch {}
  };

  const handleMisskeyShare = () => {
    if (!event || !user) return;
    const shareUrl = buildShareUrl(window.location.href, user.misskey_host);
    const misskeyShareUrl = buildMisskeyShareUrl(user.misskey_host, event.title, shareUrl);
    if (misskeyShareUrl) {
      window.open(misskeyShareUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleJoin = async (status: string) => {
    if (!id) return;
    if (!user) {
      setLoginPromptOpen(true);
      return;
    }
    setJoining(true);
    try {
      await api(`/events/${id}/join`, { method: 'POST', body: JSON.stringify({ status }) });
      await fetchEvent();
    } catch (err) {
      if (mountedRef.current) await showError(err, '参加の更新に失敗しました');
    } finally {
      if (mountedRef.current) setJoining(false);
    }
  };

  const handleJoinSurvey = async () => {
    if (!id) return;
    if (!user) {
      setLoginPromptOpen(true);
      return;
    }
    setJoining(true);
    try {
      await api(`/events/${id}/join`, { method: 'POST', body: JSON.stringify({}) });
      await fetchEvent();
    } catch (err) {
      if (mountedRef.current) await showError(err, '参加に失敗しました');
    } finally {
      if (mountedRef.current) setJoining(false);
    }
  };

  const handleLeave = async () => {
    if (!id) return;
    setJoining(true);
    try {
      await api(`/events/${id}/join`, { method: 'DELETE' });
      await fetchEvent();
    } catch (err) {
      if (mountedRef.current) await showError(err, '参加の取り消しに失敗しました');
    } finally {
      if (mountedRef.current) setJoining(false);
    }
  };

  const handleSaveComment = async () => {
    if (!id || !event?.current_user_status) return;
    setSavingComment(true);
    try {
      await api(`/events/${id}/join`, {
        method: 'POST',
        body: JSON.stringify({ status: event.current_user_status, comment: comment || '' }),
      });
      setShowComment(false);
      await fetchEvent();
    } catch (err) {
      if (mountedRef.current) await showError(err, 'コメントの保存に失敗しました');
    } finally {
      if (mountedRef.current) setSavingComment(false);
    }
  };

  const handleDeleteComment = async () => {
    if (!id || !event?.current_user_status) return;
    setSavingComment(true);
    try {
      await api(`/events/${id}/join`, {
        method: 'POST',
        body: JSON.stringify({ status: event.current_user_status, comment: '' }),
      });
      await fetchEvent();
    } catch (err) {
      if (mountedRef.current) await showError(err, 'コメントの削除に失敗しました');
    } finally {
      if (mountedRef.current) setSavingComment(false);
    }
  };

  const handleToggleOwnMark = async (index: number) => {
    if (!id || savingMarksRef.current) return;
    savingMarksRef.current = true;
    const seq = fetchSeqRef.current;
    const before = ownMarks;
    const updated = [...ownMarks];
    updated[index] = nextMark(updated[index] ?? '');
    setOwnMarks(updated);
    try {
      await api(`/events/${id}/availability`, {
        method: 'PUT',
        body: JSON.stringify({ marks: updated }),
      });
    } catch (err) {
      if (fetchSeqRef.current === seq) setOwnMarks(before);
      if (mountedRef.current) await showError(err, '回答の保存に失敗しました');
    } finally {
      savingMarksRef.current = false;
    }
  };

  const handleFinalize = async (date: string) => {
    if (!id) return;
    const ok = await confirm({
      title: '日程を確定',
      message: `${formatCandidateDateLong(date)} で確定しますか？この操作は取り消せません。`,
      confirmLabel: '確定する',
    });
    if (!ok) return;
    setFinalizing(true);
    try {
      await api(`/events/${id}/finalize`, { method: 'POST', body: JSON.stringify({ date }) });
      setFinalizeOpen(false);
      await fetchEvent();
    } catch (err) {
      if (mountedRef.current) await showError(err, '確定に失敗しました');
    } finally {
      if (mountedRef.current) setFinalizing(false);
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: 'イベント削除',
      message: 'このイベントを削除しますか？この操作は取り消せません。',
      danger: true,
      confirmLabel: '削除',
    });
    if (!ok) return;
    setUpdatingStatus(true);
    try {
      await api(`/events/${id}`, { method: 'DELETE' });
      navigate('/');
    } catch (err) {
      if (mountedRef.current) await showError(err, '削除に失敗しました');
    } finally {
      if (mountedRef.current) setUpdatingStatus(false);
    }
  };

  const handleCancel = async () => {
    const ok = await confirm({
      title: 'イベント中止',
      message: 'このイベントを中止にしますか？',
      danger: true,
      confirmLabel: '中止にする',
    });
    if (!ok) return;
    setUpdatingStatus(true);
    try {
      await api(`/events/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: EVENT_STATUS.CANCELLED }),
      });
      await fetchEvent();
    } catch (err) {
      if (mountedRef.current) await showError(err, '中止に失敗しました');
    } finally {
      if (mountedRef.current) setUpdatingStatus(false);
    }
  };

  const handlePostpone = async () => {
    const ok = await confirm({
      title: 'イベント延期',
      message: 'このイベントを延期にしますか？参加者の方へ通知されます。',
      confirmLabel: '延期にする',
    });
    if (!ok) return;
    setUpdatingStatus(true);
    try {
      await api(`/events/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: EVENT_STATUS.POSTPONED }),
      });
      await fetchEvent();
    } catch (err) {
      if (mountedRef.current) await showError(err, '延期に失敗しました');
    } finally {
      if (mountedRef.current) setUpdatingStatus(false);
    }
  };

  if (loading) {
    return (
      <PageContainer>
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      </PageContainer>
    );
  }

  if (loadError === 'login_required') {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return (
      <PageContainer>
        <Panel className="p-6 text-center sm:p-8">
          <h1 className="text-lg font-bold text-ds-text">ログインが必要です</h1>
          <p className="mt-2 text-sm text-ds-text">
            このイベントを閲覧するには、お持ちのMisskeyアカウントでログインしてください。
          </p>
          <Button
            variant="primary"
            className="mt-5"
            onClick={() => navigate(`/login?redirect=${redirect}`)}
          >
            Misskeyでログイン
          </Button>
        </Panel>
      </PageContainer>
    );
  }

  if (loadError === 'not_found') {
    return (
      <PageContainer>
        <Panel className="p-6 text-center sm:p-8">
          <h1 className="text-lg font-bold text-ds-text">イベントが見つかりません</h1>
          <p className="mt-2 text-sm text-ds-text-muted">
            削除されたか、URLが正しくない可能性があります。
          </p>
          {user && (
            <ButtonLink to="/" variant="secondary" className="mt-5">
              予定一覧へ
            </ButtonLink>
          )}
        </Panel>
      </PageContainer>
    );
  }

  if (!event) return null;

  const isCreator = user?.id === event.creator_id;
  const isAdmin = Boolean(user?.is_admin);
  const candidateDates = event.candidate_dates ?? [];
  const locationText = event.location?.trim() ?? '';
  const locationExternal = locationText ? toExternalUrl(locationText) : null;
  const contactUrl = user && event.contact_url ? toExternalUrl(event.contact_url) : null;
  const contactHost = contactUrl ? externalHost(contactUrl) : null;
  const isSurvey = event.schedule_mode === SCHEDULE_MODE.AMBIGUOUS && !event.finalized_at;
  const isFinalizedAmbiguous =
    event.schedule_mode === SCHEDULE_MODE.AMBIGUOUS && Boolean(event.finalized_at);
  const isExpired = isEventExpired(event);
  const statusInfo = getEventStatus(event);
  const myParticipant = event.participants?.find((p) => p.user_id === user?.id);
  const hasJoined = Boolean(myParticipant);
  const surveyClosed = Boolean(event.deadline && new Date(event.deadline) < new Date());
  const canEditMarks =
    isSurvey &&
    event.status === EVENT_STATUS.ACTIVE &&
    (isCreator || (Boolean(user) && hasJoined && !surveyClosed));

  const attendingCount =
    event.participants?.filter((p) => p.status === PARTICIPANT_STATUS.ATTENDING).length || 0;
  const pendingCount =
    event.participants?.filter((p) => p.status === PARTICIPANT_STATUS.PENDING).length || 0;
  const declinedCount =
    event.participants?.filter((p) => p.status === PARTICIPANT_STATUS.DECLINED).length || 0;
  const canPostpone =
    event.status === EVENT_STATUS.ACTIVE &&
    (event.schedule_mode === SCHEDULE_MODE.AMBIGUOUS
      ? Boolean(event.finalized_at)
      : Boolean(event.event_date));
  const shareItems: ActionMenuItem[] = [
    {
      key: 'copy',
      label: copied ? 'コピー完了' : 'リンクをコピー',
      icon: copied ? <IconCheck size={16} /> : <IconLink size={16} />,
      onClick: () => void handleShare(),
    },
    ...(user
      ? [
          {
            key: 'misskey',
            label: 'Misskeyで共有',
            icon: <IconExternalLink size={16} />,
            onClick: handleMisskeyShare,
          },
        ]
      : []),
  ];
  const managementItems: ActionMenuItem[] = [
    ...(!isExpired
      ? [
          {
            key: 'edit',
            label: '編集',
            icon: <IconEdit size={16} />,
            onClick: () => navigate(`/events/${event.id}/edit`),
          },
        ]
      : []),
    ...(canPostpone
      ? [
          {
            key: 'postpone',
            label: '延期',
            icon: <IconCalendarPause size={16} />,
            onClick: () => void handlePostpone(),
          },
        ]
      : []),
    ...(event.status === EVENT_STATUS.ACTIVE
      ? [
          {
            key: 'cancel',
            label: '中止',
            icon: <IconBan size={16} />,
            onClick: () => void handleCancel(),
          },
        ]
      : []),
    {
      key: 'delete',
      label: '削除',
      icon: <IconTrash size={16} />,
      onClick: () => void handleDelete(),
      tone: 'danger' as const,
      separatorBefore: true,
    },
  ];

  return (
    <PageContainer>
      {user && (
        <div className="mb-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-ds-text-muted hover:text-ds-text underline"
          >
            <IconArrowLeft size={16} />
            <span>予定一覧に戻る</span>
          </Link>
        </div>
      )}

      <Panel className="p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-ds-text">{event.title}</h1>
            <div className="mt-2">
              <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <ActionMenu
              label={copied ? 'コピー完了' : '共有'}
              icon={copied ? <IconCheck size={18} /> : <IconShare size={18} />}
              items={shareItems}
            />
            {(isCreator || isAdmin) && (
              <ActionMenu
                label="その他の操作"
                icon={<IconDots size={18} />}
                items={managementItems}
                disabled={updatingStatus}
              />
            )}
          </div>
        </div>

        {event.status === EVENT_STATUS.POSTPONED && (
          <Info tone="warning" className="mt-4">
            このイベントは延期されています。
          </Info>
        )}

        {event.has_ogp_image && (
          <div className="mt-4">
            {event.login_required ? (
              privateImageUrl && (
                <img
                  src={privateImageUrl}
                  alt="OGP画像"
                  className="max-w-full h-auto rounded-ds-md border-[0.5px] border-ds-border"
                />
              )
            ) : (
              <img
                src={eventOGPImageUrl(event.id, event.updated_at)}
                alt="OGP画像"
                className="max-w-full h-auto rounded-ds-md border-[0.5px] border-ds-border"
              />
            )}
          </div>
        )}

        {(event.description || event.notes) && (
          <div className="mt-5 space-y-4">
            {event.description && (
              <section>
                <h2 className="text-xs font-medium text-ds-text-muted">イベントの説明</h2>
                <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-ds-text">
                  {event.description}
                </p>
              </section>
            )}
            {event.notes && (
              <div className="flex items-start gap-2 rounded-ds-md border-[0.5px] border-ds-border bg-ds-surface-hover px-3.5 py-3">
                <IconNote
                  size={16}
                  className="mt-0.5 shrink-0 text-ds-text-muted"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ds-text-muted">補足メモ</p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ds-text">
                    {event.notes}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        <dl className="mt-6 space-y-4 border-t-[0.5px] border-ds-border pt-4">
          {locationText && (
            <div>
              <dt className="text-xs font-medium text-ds-text-muted">場所</dt>
              <dd className="mt-0.5 text-sm text-ds-text">
                {locationExternal ? (
                  <a
                    href={locationExternal}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    referrerPolicy="no-referrer"
                    title={locationExternal}
                    className="break-all text-ds-text underline decoration-ds-border-strong underline-offset-2 hover:text-ds-text-strong"
                  >
                    {event.location}
                  </a>
                ) : (
                  <>
                    <span className="whitespace-pre-wrap break-words">{event.location}</span>
                    {!containsHttpUrl(locationText) && (
                      <a
                        href={mapsSearchUrl(locationText)}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        className="mt-1 flex w-fit items-center gap-1 text-xs text-ds-accent-text hover:underline"
                      >
                        <IconMapPin size={14} aria-hidden="true" />
                        地図で開く
                      </a>
                    )}
                  </>
                )}
              </dd>
            </div>
          )}
          {isSurvey && candidateDates.length > 0 && (
            <div>
              <dt className="text-xs font-medium text-ds-text-muted">候補日</dt>
              <dd className="mt-1 space-y-2 text-sm text-ds-text">
                {groupCandidateDatesByMonth(candidateDates).map((group) => (
                  <div key={group.key}>
                    <p className="text-[11px] font-medium text-ds-text-muted">{group.label}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {group.dates.map((d) => (
                        <span
                          key={d}
                          title={formatCandidateDateLong(d)}
                          className="rounded-ds-full border-[0.5px] border-ds-border bg-ds-surface px-2 py-0.5 text-xs text-ds-text"
                        >
                          {formatCandidateDate(d)}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </dd>
            </div>
          )}
          {!isSurvey && event.event_date && (
            <div>
              <dt className="text-xs font-medium text-ds-text-muted">
                {isFinalizedAmbiguous ? '開催日' : '予定日'}
              </dt>
              <dd className="mt-0.5 text-sm text-ds-text">
                {isFinalizedAmbiguous
                  ? formatDateOnly(event.event_date)
                  : formatDate(event.event_date)}
              </dd>
            </div>
          )}
          {event.deadline && (
            <div>
              <dt className="text-xs font-medium text-ds-text-muted">回答期限</dt>
              <dd className="mt-0.5 text-sm text-ds-text">{formatDate(event.deadline)}</dd>
            </div>
          )}
          {contactUrl && contactHost && (
            <div>
              <dt className="text-xs font-medium text-ds-text-muted">連絡ツール</dt>
              <dd className="mt-0.5 text-sm">
                <a
                  href={contactUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  referrerPolicy="no-referrer"
                  title={contactUrl}
                  className="inline-flex max-w-full items-center gap-1 break-all text-ds-accent-text underline decoration-ds-border-strong underline-offset-2 hover:text-ds-text-strong"
                >
                  <IconExternalLink size={14} className="shrink-0" aria-hidden="true" />
                  <span className="break-all">{contactHost}</span>
                  <span className="shrink-0 text-xs text-ds-text-muted">を開く</span>
                </a>
              </dd>
            </div>
          )}
          {event.notification_timing && event.notification_timing.length > 0 && (
            <div>
              <dt className="text-xs font-medium text-ds-text-muted">通知タイミング</dt>
              <dd className="mt-0.5 text-sm text-ds-text">
                {event.notification_timing.map(timingLabel).join(', ')}
              </dd>
            </div>
          )}
          {event.creator && (
            <div>
              <dt className="text-xs font-medium text-ds-text-muted">作成者</dt>
              <dd className="mt-0.5">
                <UserLink user={event.creator} showAvatar={false} />
              </dd>
            </div>
          )}
        </dl>
      </Panel>

      {isSurvey ? (
        <Panel className="mt-6 p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-bold text-ds-text">出欠表</h2>
            {isCreator && event.status === EVENT_STATUS.ACTIVE && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<IconCalendarEvent size={16} />}
                onClick={() => setFinalizeOpen(true)}
              >
                日程を確定
              </Button>
            )}
          </div>

          <div className="mt-4">
            <ScheduleAvailabilityTable
              event={event}
              currentUserId={user?.id ?? ''}
              ownMarks={ownMarks}
              editable={canEditMarks}
              onToggleOwnMark={handleToggleOwnMark}
            />
          </div>

          {!isCreator && event.status === EVENT_STATUS.ACTIVE && (
            <div className="mt-4 flex items-center gap-3">
              {surveyClosed ? (
                <span className="text-xs text-ds-text-muted">回答受付は終了しました</span>
              ) : !user ? (
                <Button variant="primary" size="sm" onClick={() => setLoginPromptOpen(true)}>
                  参加
                </Button>
              ) : hasJoined ? (
                <Button variant="ghost" size="sm" disabled={joining} onClick={handleLeave}>
                  参加を取り消す
                </Button>
              ) : (
                <Button variant="primary" size="sm" disabled={joining} onClick={handleJoinSurvey}>
                  参加
                </Button>
              )}
            </div>
          )}
        </Panel>
      ) : (
        <>
          {event.status === EVENT_STATUS.ACTIVE && !isExpired && (
            <Panel className="mt-6 p-5 sm:p-6">
              {!isCreator && (
                <>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="grid w-full grid-cols-3 gap-1 rounded-ds-md border-[0.5px] border-ds-border bg-ds-surface-hover p-1">
                      {(
                        [
                          { value: PARTICIPANT_STATUS.ATTENDING, label: '参加' },
                          { value: PARTICIPANT_STATUS.PENDING, label: '検討中' },
                          { value: PARTICIPANT_STATUS.DECLINED, label: '不参加' },
                        ] as const
                      ).map((opt) => {
                        const active = event.current_user_status === opt.value;
                        return (
                          <Button
                            key={opt.value}
                            type="button"
                            variant={active ? 'primary' : 'ghost'}
                            size="sm"
                            disabled={joining}
                            onClick={() => handleJoin(opt.value)}
                          >
                            {opt.label}
                          </Button>
                        );
                      })}
                    </div>
                    {event.current_user_status && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={joining}
                        onClick={handleLeave}
                      >
                        回答を取り消す
                      </Button>
                    )}
                  </div>
                  {!user && (
                    <p className="mt-3 text-xs text-ds-text-muted">
                      参加表明にはMisskeyアカウントでのログインが必要です
                    </p>
                  )}
                </>
              )}

              {!isCreator && event.current_user_status && (
                <div className="mt-4">
                  {showComment ? (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                      <div className="flex-1">
                        <Input
                          type="text"
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          placeholder="一言コメント"
                          maxLength={50}
                        />
                        <div className="mt-1 text-right text-xs text-ds-text-muted">
                          {comment.length}/50
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={savingComment}
                          onClick={handleSaveComment}
                        >
                          {savingComment ? '保存中' : '保存'}
                        </Button>
                        {comment && (
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={savingComment}
                            onClick={handleDeleteComment}
                          >
                            削除
                          </Button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowComment(true)}
                      className="text-xs text-ds-text-muted hover:text-ds-text underline"
                    >
                      {comment ? 'コメントを編集' : '+ 一言コメントを追加'}
                    </button>
                  )}
                </div>
              )}
            </Panel>
          )}

          <Panel className="mt-6 p-5 sm:p-6">
            <h2 className="text-base font-bold text-ds-text">参加者</h2>
            {event.participants && event.participants.length > 0 ? (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap gap-4 text-xs font-medium text-ds-text-muted">
                  <span>参加: {attendingCount}</span>
                  <span>検討中: {pendingCount}</span>
                  <span>不参加: {declinedCount}</span>
                </div>
                <div className="divide-y-[0.5px] divide-ds-border">
                  {event.participants.map((p) => {
                    const pStatus = getParticipantStatus(p.status);
                    return (
                      <div key={p.id} className="py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <UserLink user={p.user} />
                          </div>
                          <Badge tone={pStatus.tone}>{pStatus.label}</Badge>
                        </div>
                        {p.comment && (
                          <p className="mt-1 pl-8 text-xs text-ds-text-muted">{p.comment}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-ds-text-muted">まだ参加者がいません</p>
            )}
          </Panel>
        </>
      )}

      {finalizeOpen && (
        <FinalizeDialog
          dates={candidateDates.filter((d) => d >= todayISODate())}
          busy={finalizing}
          onClose={() => setFinalizeOpen(false)}
          onConfirm={handleFinalize}
        />
      )}
      <LoginPromptDialog open={loginPromptOpen} onClose={closeLoginPrompt} />
    </PageContainer>
  );
}
