import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { IconArrowsLeftRight, IconCalendar } from '@tabler/icons-react';
import { api, apiBlob } from '@shared/api/client';
import { EVENT_STATUS, SCHEDULE_MODE } from '@shared/constants';
import { useAuth } from '@features/auth/hooks/useAuth';
import type {
  AvailabilityMark,
  CreateEventInput,
  Event,
  EventLimitInfo,
  EventStatus,
  ScheduleMode,
  UpdateEventInput,
} from '@shared/types';
import {
  Button,
  Chip,
  Field,
  Info,
  Input,
  PageContainer,
  PageHeader,
  Panel,
  Select,
  Spinner,
  Switch,
  Tabs,
  Textarea,
  useConfirm,
} from '@design-system/index';
import { cn } from '@design-system/lib/cn';
import { CandidateDatePickerDialog } from '../components/CandidateDatePickerDialog';
import { DateTimeField } from '../components/DateTimeField';
import { createEventWithImage } from '../lib/eventApi';
import { toExternalUrl } from '../lib/links';
import {
  MAX_CANDIDATE_DATES,
  candidateDatesEqual,
  earliestCandidateDate,
  formatCandidateDateLong,
  groupCandidateDatesByMonth,
  markSymbol,
  markTextClass,
  nextMark,
  removeCandidateDate,
  sortCandidateDates,
  tomorrowISODate,
} from '../lib/schedule';

const statusTabs: Array<{ value: EventStatus; label: string }> = [
  { value: EVENT_STATUS.ACTIVE, label: '募集中' },
  { value: EVENT_STATUS.POSTPONED, label: '延期' },
  { value: EVENT_STATUS.CANCELLED, label: '中止' },
  { value: EVENT_STATUS.COMPLETED, label: '終了' },
];

const timingPresets = [
  { label: '1時間前', value: 60 },
  { label: '1日前', value: 1440 },
  { label: '3日前', value: 4320 },
];

function toLocalDateTimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CreateEditEventPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const confirm = useConfirm();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [contactUrl, setContactUrl] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [notifTiming, setNotifTiming] = useState<number[]>([]);
  const [customTiming, setCustomTiming] = useState('');
  const [timingUnit, setTimingUnit] = useState('60');
  const [status, setStatus] = useState<EventStatus>(EVENT_STATUS.ACTIVE);
  const [linkOnly, setLinkOnly] = useState(false);
  const [loginRequired, setLoginRequired] = useState(false);
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>(SCHEDULE_MODE.NORMAL);
  const [candidateDates, setCandidateDates] = useState<string[]>([]);
  const [initialCandidateDates, setInitialCandidateDates] = useState<string[]>([]);
  const [marksByDate, setMarksByDate] = useState<Record<string, AvailabilityMark>>({});
  const [creatorId, setCreatorId] = useState('');
  const [finalizedAt, setFinalizedAt] = useState<string | null>(null);
  const [pickerMode, setPickerMode] = useState<'calendar' | 'range' | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchingEvent, setFetchingEvent] = useState(isEdit);
  const [error, setError] = useState('');
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [limitInfo, setLimitInfo] = useState<EventLimitInfo | null>(null);
  const [ogpHasImage, setOgpHasImage] = useState(false);
  const [ogpVersion, setOgpVersion] = useState(0);
  const [ogpUploading, setOgpUploading] = useState(false);
  const [ogpError, setOgpError] = useState('');
  const [ogpFile, setOgpFile] = useState<File | null>(null);
  const [ogpPreviewUrl, setOgpPreviewUrl] = useState<string | null>(null);
  const [ogpExistingUrl, setOgpExistingUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);

  const candidateDatesChanged = useMemo(
    () => !candidateDatesEqual(candidateDates, initialCandidateDates),
    [candidateDates, initialCandidateDates],
  );

  const marks = useMemo(
    () => candidateDates.map((d) => marksByDate[d] ?? '') as AvailabilityMark[],
    [candidateDates, marksByDate],
  );

  const isCreator = !isEdit || user?.id === creatorId;
  const deadlineIsFuture = Boolean(deadline && new Date(deadline) > new Date());
  const scheduleFixed =
    scheduleMode === SCHEDULE_MODE.AMBIGUOUS ? Boolean(finalizedAt) : Boolean(eventDate);
  const availableStatusTabs = statusTabs.filter(
    (tab) =>
      tab.value !== EVENT_STATUS.POSTPONED || scheduleFixed || status === EVENT_STATUS.POSTPONED,
  );
  const canEditCandidates =
    scheduleMode === SCHEDULE_MODE.AMBIGUOUS &&
    (!isEdit || (status === EVENT_STATUS.ACTIVE && !finalizedAt && deadlineIsFuture));
  const canEditOwnMarks = isCreator && canEditCandidates;
  const pastCandidateCount = candidateDates.filter((d) => d < tomorrowISODate()).length;

  useEffect(
    () => () => {
      if (ogpPreviewUrl) URL.revokeObjectURL(ogpPreviewUrl);
    },
    [ogpPreviewUrl],
  );

  useEffect(() => {
    if (!isEdit || !id || !ogpHasImage) {
      setOgpExistingUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    apiBlob(`/events/${id}/image`)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setOgpExistingUrl(objectUrl);
      })
      .catch(() => {
        if (active) setOgpExistingUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isEdit, id, ogpHasImage, ogpVersion]);

  useEffect(() => {
    mountedRef.current = true;
    if (isEdit && id) {
      setFetchingEvent(true);
      api<Event>(`/events/${id}`)
        .then((e) => {
          if (!mountedRef.current) return;
          setTitle(e.title);
          setDescription(e.description || '');
          setLocation(e.location || '');
          setNotes(e.notes || '');
          setContactUrl(e.contact_url || '');
          setEventDate(e.event_date ? toLocalDateTimeInput(e.event_date) : '');
          setDeadline(e.deadline ? toLocalDateTimeInput(e.deadline) : '');
          setNotifTiming(e.notification_timing ?? []);
          setStatus(e.status);
          setLinkOnly(e.link_only ?? false);
          setLoginRequired(e.login_required ?? false);
          setOgpHasImage(Boolean(e.has_ogp_image));
          setScheduleMode(e.schedule_mode ?? SCHEDULE_MODE.NORMAL);
          setCreatorId(e.creator_id);
          setFinalizedAt(e.finalized_at ?? null);
          const rawDates = e.candidate_dates ?? [];
          const cd = sortCandidateDates(rawDates);
          setCandidateDates(cd);
          setInitialCandidateDates(cd);
          const own = e.availability?.find((a) => a.user_id === e.creator_id);
          const map: Record<string, AvailabilityMark> = {};
          rawDates.forEach((d, i) => {
            map[d] = own?.marks?.[i] ?? '';
          });
          setMarksByDate(map);
        })
        .catch(() => {
          if (mountedRef.current) navigate('/');
        })
        .finally(() => {
          if (mountedRef.current) setFetchingEvent(false);
        });
    }
    return () => {
      mountedRef.current = false;
    };
  }, [isEdit, id, navigate]);

  useEffect(() => {
    if (isEdit) return;
    api<EventLimitInfo>('/events/remaining')
      .then(setLimitInfo)
      .catch(() => {});
  }, [isEdit]);

  const validation = useMemo(() => {
    const errors: { field: string; message: string }[] = [];
    const add = (field: string, message: string) => errors.push({ field, message });
    if (!title.trim()) add('タイトル', 'タイトルを入力してください');
    if (contactUrl.trim() && !toExternalUrl(contactUrl)) {
      add('連絡ツールURL', 'http://またはhttps://で始まるURLを入力してください');
    }
    const now = new Date();
    const evDate = eventDate ? new Date(eventDate) : null;
    const dlDate = deadline ? new Date(deadline) : null;
    if (scheduleMode === SCHEDULE_MODE.AMBIGUOUS) {
      if (candidateDates.length === 0) {
        add('候補日', '候補日を1日以上選択してください');
      } else if (candidateDates.length > MAX_CANDIDATE_DATES) {
        add('候補日', `候補日は最大${MAX_CANDIDATE_DATES}日までです`);
      }
      const requiresFuture = !isEdit || candidateDatesChanged;
      if (requiresFuture && candidateDates.some((d) => d < tomorrowISODate())) {
        add('候補日', '候補日は現在より未来の日付を指定してください');
      }
      if (!dlDate) add('回答期限', '曖昧日程モードでは回答期限を指定してください');
      if (requiresFuture && dlDate && dlDate < now) {
        add('回答期限', '回答期限は現在より未来の日時を指定してください');
      }
      const earliest = earliestCandidateDate(candidateDates);
      if (dlDate && earliest && dlDate >= new Date(`${earliest}T00:00:00`)) {
        add('回答期限', '回答期限は候補日の開始日より前に設定してください');
      }
    } else {
      if (!isEdit && evDate && evDate < now) {
        add('予定日', '予定日は現在より未来の日時を指定してください');
      }
      if (!isEdit && dlDate && dlDate < now) {
        add('回答期限', '回答期限は現在より未来の日時を指定してください');
      }
      if (evDate && dlDate && dlDate > evDate) {
        add('回答期限', '回答期限は予定日より前に設定してください');
      }
    }
    return { errors, valid: errors.length === 0 };
  }, [
    isEdit,
    title,
    contactUrl,
    eventDate,
    deadline,
    scheduleMode,
    candidateDates,
    candidateDatesChanged,
  ]);

  const markTouched = (field: string) => {
    setTouchedFields((prev) => ({ ...prev, [field]: true }));
  };

  const fieldError = (field: string) => {
    if (!submitted && !touchedFields[field]) return undefined;
    return validation.errors.find((e) => e.field === field)?.message;
  };

  const handleAddCustomTiming = () => {
    if (!customTiming.trim()) return;
    const num = parseInt(customTiming.trim(), 10);
    const unit = parseInt(timingUnit, 10);
    if (isNaN(num) || num <= 0) return;
    const value = num * unit;
    if (!notifTiming.includes(value)) {
      setNotifTiming([...notifTiming, value]);
      setCustomTiming('');
    }
  };

  const toggleMark = (date: string) => {
    setMarksByDate((prev) => ({ ...prev, [date]: nextMark(prev[date] ?? '') }));
  };

  const handleRemoveCandidateDate = (date: string) => {
    setCandidateDates((prev) => removeCandidateDate(prev, date));
    setMarksByDate((prev) => {
      const next = { ...prev };
      delete next[date];
      return next;
    });
  };

  const handleCandidateDatesConfirm = (next: string[]) => {
    const sorted = sortCandidateDates(next);
    setCandidateDates(sorted);
    setMarksByDate((prev) => {
      const kept: Record<string, AvailabilityMark> = {};
      sorted.forEach((d) => {
        if (Object.prototype.hasOwnProperty.call(prev, d)) kept[d] = prev[d];
      });
      return kept;
    });
    setPickerMode(null);
  };

  const handleClearCandidateDates = async () => {
    if (candidateDates.length === 0) return;
    const ok = await confirm({
      title: '候補日をクリア',
      message: '選択済みの候補日と自分の回答をすべて削除しますか？',
      danger: true,
      confirmLabel: 'クリア',
    });
    if (!ok) return;
    setCandidateDates([]);
    setMarksByDate({});
  };

  const handleRemovePastCandidateDates = () => {
    const min = tomorrowISODate();
    handleCandidateDatesConfirm(candidateDates.filter((d) => d >= min));
  };

  const uploadImageToEvent = async (eventId: string, file: File) => {
    setOgpUploading(true);
    setOgpError('');
    try {
      const form = new FormData();
      form.append('image', file);
      await api(`/events/${eventId}/image`, { method: 'POST', body: form });
      setOgpHasImage(true);
      setOgpVersion((v) => v + 1);
    } catch (err) {
      setOgpError(err instanceof Error ? err.message : '画像のアップロードに失敗しました');
    } finally {
      setOgpUploading(false);
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
      setOgpError('JPGまたはPNGのみアップロードできます');
      return;
    }
    setOgpError('');
    if (isEdit && id) {
      void uploadImageToEvent(id, file);
    } else {
      setOgpFile(file);
      setOgpPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleImageDelete = async () => {
    if (!id) return;
    setOgpUploading(true);
    setOgpError('');
    try {
      await api(`/events/${id}/image`, { method: 'DELETE' });
      setOgpHasImage(false);
      setOgpVersion((v) => v + 1);
    } catch (err) {
      setOgpError(err instanceof Error ? err.message : '画像の削除に失敗しました');
    } finally {
      setOgpUploading(false);
    }
  };

  const handleImageRemove = () => {
    setOgpFile(null);
    setOgpPreviewUrl(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError('');
    if (!validation.valid) return;

    setLoading(true);
    const timing = [...notifTiming];
    if (customTiming.trim()) {
      const parsed = parseInt(customTiming.trim(), 10);
      const unit = parseInt(timingUnit, 10);
      if (!isNaN(parsed) && parsed > 0) {
        const value = parsed * unit;
        if (!timing.includes(value)) {
          timing.push(value);
        }
      }
    }

    try {
      if (isEdit && id) {
        const payload: UpdateEventInput = {
          title,
          description: description || null,
          location: location || null,
          notes: notes || null,
          contact_url: contactUrl.trim() ? contactUrl.trim() : null,
          deadline: deadline ? new Date(deadline).toISOString() : null,
          notification_timing: timing,
          status,
          link_only: linkOnly,
          login_required: loginRequired,
        };
        if (scheduleMode !== SCHEDULE_MODE.AMBIGUOUS) {
          payload.event_date = eventDate ? new Date(eventDate).toISOString() : null;
        } else if (canEditCandidates) {
          payload.candidate_dates = candidateDates;
          if (canEditOwnMarks) payload.marks = marks;
        }
        await api(`/events/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        const payload: CreateEventInput = {
          title,
          description: description || undefined,
          location: location || undefined,
          notes: notes || undefined,
          contact_url: contactUrl.trim() || undefined,
          deadline: deadline ? new Date(deadline).toISOString() : undefined,
          ...(timing.length > 0 ? { notification_timing: timing } : {}),
          link_only: linkOnly,
          login_required: loginRequired,
          schedule_mode: scheduleMode,
        };
        if (scheduleMode === SCHEDULE_MODE.AMBIGUOUS) {
          payload.candidate_dates = candidateDates;
          payload.marks = marks;
        } else {
          payload.event_date = eventDate ? new Date(eventDate).toISOString() : undefined;
        }
        const result = await createEventWithImage(payload, ogpFile);
        if (result.imageFailed) {
          navigate(`/events/${result.event.id}/edit`);
          return;
        }
      }
      navigate(isEdit ? `/events/${id}` : '/');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存に失敗しました');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const limitReached =
    !isEdit && Boolean(limitInfo && limitInfo.max > 0 && limitInfo.current >= limitInfo.max);

  const modeCardClass = (active: boolean) =>
    cn(
      'rounded-ds-md border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60',
      active
        ? 'border-ds-accent bg-ds-accent-subtle'
        : 'border-ds-border bg-ds-surface hover:bg-ds-surface-hover',
    );

  if (fetchingEvent) {
    return (
      <PageContainer>
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader title={isEdit ? 'イベント編集' : '新規イベント'} />

      <form onSubmit={handleSubmit} className="space-y-4 pb-16 min-[501px]:pb-0">
        <Panel className="p-5 sm:p-6">
          {limitReached && (
            <Info tone="danger">
              イベント数の上限（{limitInfo?.max}
              件）に達しています。新しいイベントを作成するには、既存のイベントを削除するか、完了/中止にしてください。
            </Info>
          )}

          <section className={cn('space-y-4', limitReached && 'mt-4')}>
            <h2 className="text-sm font-bold text-ds-text">基本情報</h2>
            <Field label="タイトル" required error={fieldError('タイトル')}>
              <Input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => markTouched('タイトル')}
                maxLength={200}
              />
            </Field>
            <Field
              label="イベントの説明"
              hint="参加者に表示されます。日程や持ち物、注意事項などを自由に記載できます。"
            >
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={5}
                maxLength={5000}
                placeholder="イベントの内容、集合場所、持ち物など"
              />
              <p className="text-right text-xs text-ds-text-muted">{description.length} / 5000</p>
            </Field>
            <Field
              label="補足メモ"
              hint="イベントの説明とは別に、参加者へ短い注記として表示されます（任意）"
            >
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                maxLength={255}
                placeholder="定員や注意事項など、短い補足があれば"
              />
              <p className="text-right text-xs text-ds-text-muted">{notes.length} / 255</p>
            </Field>
          </section>

          <section className="mt-6 space-y-4 border-t-[0.5px] border-ds-border pt-6">
            <h2 className="text-sm font-bold text-ds-text">OGP画像</h2>
            <Field hint="JPG/PNGのみ。大きい画像は1200×630に縮小・圧縮されます（任意）">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png"
                className="hidden"
                onChange={handleFileSelect}
              />
              {isEdit && ogpHasImage && (
                <div className="space-y-3">
                  {ogpExistingUrl && (
                    <img
                      src={ogpExistingUrl}
                      alt="OGP画像プレビュー"
                      className="max-w-full h-auto rounded-ds-md border-[0.5px] border-ds-border"
                    />
                  )}
                  <Button
                    type="button"
                    variant="danger-ghost"
                    size="sm"
                    disabled={ogpUploading}
                    onClick={handleImageDelete}
                  >
                    {ogpUploading ? '削除中...' : '画像を削除'}
                  </Button>
                </div>
              )}
              {isEdit && !ogpHasImage && (
                <div className="space-y-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={ogpUploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {ogpUploading ? 'アップロード中...' : '画像を追加'}
                  </Button>
                </div>
              )}
              {!isEdit && ogpFile && (
                <div className="space-y-3">
                  <img
                    src={ogpPreviewUrl ?? ''}
                    alt="OGP画像プレビュー"
                    className="max-w-full h-auto rounded-ds-md border-[0.5px] border-ds-border"
                  />
                  <Button
                    type="button"
                    variant="danger-ghost"
                    size="sm"
                    onClick={handleImageRemove}
                  >
                    画像を削除
                  </Button>
                </div>
              )}
              {!isEdit && !ogpFile && (
                <div className="space-y-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    画像を追加
                  </Button>
                </div>
              )}
            </Field>
            {ogpError && <p className="text-xs text-ds-danger-text">{ogpError}</p>}
          </section>

          <section className="mt-6 space-y-4 border-t-[0.5px] border-ds-border pt-6">
            <h2 className="text-sm font-bold text-ds-text">日程</h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={isEdit}
                aria-pressed={scheduleMode === SCHEDULE_MODE.NORMAL}
                onClick={() => setScheduleMode(SCHEDULE_MODE.NORMAL)}
                className={modeCardClass(scheduleMode === SCHEDULE_MODE.NORMAL)}
              >
                <span className="block text-sm font-medium text-ds-text">単一日程で調整</span>
                <span className="mt-1 block text-xs text-ds-text-muted">
                  1つの日時で参加者を募集します
                </span>
              </button>
              <button
                type="button"
                disabled={isEdit}
                aria-pressed={scheduleMode === SCHEDULE_MODE.AMBIGUOUS}
                onClick={() => setScheduleMode(SCHEDULE_MODE.AMBIGUOUS)}
                className={modeCardClass(scheduleMode === SCHEDULE_MODE.AMBIGUOUS)}
              >
                <span className="block text-sm font-medium text-ds-text">候補日で出欠調整</span>
                <span className="mt-1 block text-xs text-ds-text-muted">
                  複数の候補日に○△×を集めて日程を決めます
                </span>
              </button>
            </div>
            {isEdit && (
              <p className="text-xs text-ds-text-muted">作成後にモードは変更できません。</p>
            )}

            {scheduleMode === SCHEDULE_MODE.AMBIGUOUS ? (
              <>
                {canEditCandidates ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-ds-text">候補日</span>
                        <span
                          className={cn(
                            'rounded-ds-full px-2 py-0.5 text-xs font-bold',
                            candidateDates.length > MAX_CANDIDATE_DATES
                              ? 'bg-ds-danger-subtle text-ds-danger-text'
                              : 'bg-ds-accent-subtle text-ds-accent-text',
                          )}
                        >
                          {candidateDates.length} / {MAX_CANDIDATE_DATES}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        {pastCandidateCount > 0 && (
                          <button
                            type="button"
                            onClick={handleRemovePastCandidateDates}
                            className="text-xs text-ds-warning-text underline hover:text-ds-text"
                          >
                            過去を削除
                          </button>
                        )}
                        {candidateDates.length > 0 && (
                          <button
                            type="button"
                            onClick={handleClearCandidateDates}
                            className="text-xs text-ds-text-muted underline hover:text-ds-text"
                          >
                            すべてクリア
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        leftIcon={<IconCalendar size={16} />}
                        onClick={() => setPickerMode('calendar')}
                      >
                        カレンダー
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        leftIcon={<IconArrowsLeftRight size={16} />}
                        onClick={() => setPickerMode('range')}
                      >
                        期間で追加
                      </Button>
                    </div>
                    {fieldError('候補日') && (
                      <p className="text-xs text-ds-danger-text">{fieldError('候補日')}</p>
                    )}

                    {candidateDates.length === 0 ? (
                      <div className="rounded-ds-md border-[0.5px] border-dashed border-ds-border px-3 py-6 text-center text-xs text-ds-text-muted">
                        候補日を追加してください
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {groupCandidateDatesByMonth(candidateDates).map((group) => (
                          <div key={group.key} className="space-y-1.5">
                            <p className="text-xs font-medium text-ds-text-muted">{group.label}</p>
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                              {group.dates.map((d) => {
                                const mark = marksByDate[d] ?? '';
                                return (
                                  <div
                                    key={d}
                                    className="flex items-center justify-between gap-2 rounded-ds-md border-[0.5px] border-ds-border bg-ds-surface px-3 py-2"
                                  >
                                    <span className="text-sm text-ds-text">
                                      {formatCandidateDateLong(d)}
                                    </span>
                                    <div className="flex items-center gap-1">
                                      {isCreator &&
                                        (canEditOwnMarks ? (
                                          <button
                                            type="button"
                                            aria-label={`${formatCandidateDateLong(d)}：現在${markSymbol(mark) || '未回答'}。タップで変更`}
                                            onClick={() => toggleMark(d)}
                                            className="flex h-9 min-w-9 items-center justify-center rounded-ds-md border-[0.5px] border-ds-border bg-ds-surface px-1 text-base font-bold transition-colors hover:bg-ds-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-focus"
                                          >
                                            <span className={markTextClass(mark)}>
                                              {markSymbol(mark) || '未'}
                                            </span>
                                          </button>
                                        ) : (
                                          <span
                                            className={cn(
                                              'flex h-9 min-w-9 items-center justify-center text-base font-bold',
                                              markTextClass(mark),
                                            )}
                                          >
                                            {markSymbol(mark) || '未'}
                                          </span>
                                        ))}
                                      <button
                                        type="button"
                                        aria-label={`${formatCandidateDateLong(d)}を候補日から削除`}
                                        onClick={() => handleRemoveCandidateDate(d)}
                                        className="flex h-9 w-9 items-center justify-center rounded-ds-md text-ds-text-muted hover:bg-ds-danger-subtle hover:text-ds-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-focus"
                                      >
                                        ×
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {isEdit && (
                      <Info tone="info">
                        残した日付の回答は引き継がれます。追加した日付は未回答になり、削除した日付の回答は失われます。
                      </Info>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Field label="候補日" error={fieldError('候補日')}>
                      {candidateDates.length === 0 ? (
                        <p className="text-sm text-ds-text-muted">候補日がありません</p>
                      ) : (
                        <div className="space-y-2">
                          {groupCandidateDatesByMonth(candidateDates).map((group) => (
                            <div key={group.key}>
                              <p className="text-xs font-medium text-ds-text-muted">
                                {group.label}
                              </p>
                              <p className="text-sm text-ds-text">
                                {group.dates.map(formatCandidateDateLong).join('、')}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </Field>
                    {isEdit && (
                      <p className="text-xs text-ds-text-muted">
                        {finalizedAt
                          ? '日程が確定済みのため候補日は変更できません。'
                          : status !== EVENT_STATUS.ACTIVE
                            ? status === EVENT_STATUS.POSTPONED
                              ? '延期のため候補日は変更できません。'
                              : '終了または中止のため候補日は変更できません。'
                            : '回答期限を過ぎているため候補日は変更できません。'}
                      </p>
                    )}
                  </div>
                )}

                <Field label="回答期限" required error={fieldError('回答期限')}>
                  <DateTimeField
                    mode="datetime-local"
                    value={deadline}
                    onChange={setDeadline}
                    onBlur={() => markTouched('回答期限')}
                  />
                </Field>
              </>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="予定日" error={fieldError('予定日')}>
                  <DateTimeField
                    mode="datetime-local"
                    value={eventDate}
                    onChange={setEventDate}
                    onBlur={() => markTouched('予定日')}
                  />
                </Field>
                <Field label="回答期限" error={fieldError('回答期限')}>
                  <DateTimeField
                    mode="datetime-local"
                    value={deadline}
                    onChange={setDeadline}
                    onBlur={() => markTouched('回答期限')}
                  />
                </Field>
              </div>
            )}
          </section>

          <section className="mt-6 border-t-[0.5px] border-ds-border pt-6">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-ds-text [&::-webkit-details-marker]:hidden">
                <span>詳細設定</span>
                <span
                  aria-hidden="true"
                  className="text-ds-text-muted transition-transform group-open:rotate-180"
                >
                  ▾
                </span>
              </summary>
              <div className="mt-4 space-y-4">
                <Field label="場所">
                  <Input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    maxLength={255}
                  />
                </Field>

                <Field
                  label="連絡ツールURL"
                  hint="DiscordやSlackなど、参加者との連絡に使う外部ツールのURL（任意）"
                  error={fieldError('連絡ツールURL')}
                >
                  <Input
                    type="url"
                    inputMode="url"
                    value={contactUrl}
                    onChange={(e) => setContactUrl(e.target.value)}
                    onBlur={() => markTouched('連絡ツールURL')}
                    placeholder="https://discord.gg/..."
                    maxLength={2048}
                  />
                </Field>

                <Field label="通知タイミング（期限前）">
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {timingPresets.map((preset) => {
                        const active = notifTiming.includes(preset.value);
                        return (
                          <Button
                            key={preset.value}
                            type="button"
                            variant={active ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => {
                              if (active) {
                                setNotifTiming(notifTiming.filter((v) => v !== preset.value));
                              } else {
                                setNotifTiming([...notifTiming, preset.value]);
                              }
                            }}
                          >
                            {preset.label}
                          </Button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="w-28 sm:w-32">
                        <Input
                          type="number"
                          min="1"
                          value={customTiming}
                          onChange={(e) => setCustomTiming(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (e.nativeEvent.isComposing) return;
                              e.preventDefault();
                              handleAddCustomTiming();
                            }
                          }}
                          placeholder="時間"
                          className="h-9"
                        />
                      </div>
                      <div className="w-24">
                        <Select
                          value={timingUnit}
                          onChange={(e) => setTimingUnit(e.target.value)}
                          className="h-9"
                        >
                          <option value="1">分前</option>
                          <option value="60">時間前</option>
                          <option value="1440">日前</option>
                          <option value="10080">週間前</option>
                        </Select>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        className="h-9"
                        onClick={handleAddCustomTiming}
                      >
                        追加
                      </Button>
                    </div>

                    {notifTiming.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {notifTiming.map((v) => {
                          const label =
                            v >= 10080
                              ? `${v / 10080}週間前`
                              : v >= 1440
                                ? `${v / 1440}日前`
                                : v >= 60
                                  ? `${v / 60}時間前`
                                  : `${v}分前`;
                          return (
                            <Chip
                              key={v}
                              onClick={() => setNotifTiming(notifTiming.filter((x) => x !== v))}
                            >
                              <span>{label}</span>
                              <span aria-hidden="true">&times;</span>
                            </Chip>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </Field>

                <Switch
                  checked={linkOnly}
                  onChange={setLinkOnly}
                  label="リンクでのみ公開する"
                  description="オンにすると募集中一覧に表示されず、リンクを知っている人のみ閲覧できます"
                />

                <Switch
                  checked={loginRequired}
                  onChange={setLoginRequired}
                  label="ログインユーザーのみ閲覧可能にする"
                  description="オンにすると、リンクを知っていてもログインしないとイベントを閲覧できません"
                />

                {isEdit && (
                  <Field label="ステータス">
                    <Tabs
                      items={availableStatusTabs}
                      value={status}
                      onChange={setStatus}
                      variant="segmented"
                    />
                  </Field>
                )}
              </div>
            </details>
          </section>

          {error && (
            <div className="mt-6">
              <Info tone="danger">{error}</Info>
            </div>
          )}
        </Panel>

        <div className="fixed inset-x-0 bottom-[var(--ds-bottom-nav-offset)] z-30 flex gap-2 border-t-[0.5px] border-ds-border bg-ds-bg px-3 py-3 min-[501px]:sticky min-[501px]:bottom-0 min-[501px]:left-auto min-[501px]:right-auto min-[501px]:-mx-3 sm:-mx-4 sm:px-4">
          <Button
            type="submit"
            variant="primary"
            disabled={loading || limitReached || (submitted && !validation.valid)}
          >
            {loading ? '保存中...' : '保存'}
          </Button>
          <Button type="button" variant="secondary" onClick={() => navigate(-1)}>
            キャンセル
          </Button>
        </div>
      </form>

      {pickerMode && (
        <CandidateDatePickerDialog
          mode={pickerMode}
          selected={candidateDates}
          max={MAX_CANDIDATE_DATES}
          min={tomorrowISODate()}
          onClose={() => setPickerMode(null)}
          onConfirm={handleCandidateDatesConfirm}
        />
      )}
    </PageContainer>
  );
}
