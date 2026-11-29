import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '@shared/api/client';
import type {
  AvailabilityMark,
  CreateEventInput,
  Event,
  EventLimitInfo,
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
} from '@design-system/index';
import {
  countDaysInclusive,
  formatCandidateDateLong,
  generateCandidateDates,
  markSymbol,
  markTextClass,
  nextMark,
  tomorrowISODate,
} from '../lib/schedule';

const statusTabs = [
  { value: 'active', label: '募集中' },
  { value: 'cancelled', label: '中止' },
  { value: 'completed', label: '終了' },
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

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [notifTiming, setNotifTiming] = useState<number[]>([]);
  const [customTiming, setCustomTiming] = useState('');
  const [timingUnit, setTimingUnit] = useState('60');
  const [status, setStatus] = useState('active');
  const [linkOnly, setLinkOnly] = useState(false);
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('normal');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [marksByDate, setMarksByDate] = useState<Record<string, AvailabilityMark>>({});
  const [loading, setLoading] = useState(false);
  const [fetchingEvent, setFetchingEvent] = useState(isEdit);
  const [error, setError] = useState('');
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [limitInfo, setLimitInfo] = useState<EventLimitInfo | null>(null);
  const mountedRef = useRef(true);

  const candidateDates = useMemo(() => {
    if (scheduleMode !== 'ambiguous') return [];
    return generateCandidateDates(startDate, endDate);
  }, [scheduleMode, startDate, endDate]);

  const candidateDayCount = useMemo(
    () => (scheduleMode === 'ambiguous' ? countDaysInclusive(startDate, endDate) : 0),
    [scheduleMode, startDate, endDate],
  );

  const marks = useMemo(
    () => candidateDates.map((d) => marksByDate[d] ?? '') as AvailabilityMark[],
    [candidateDates, marksByDate],
  );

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
          setEventDate(e.event_date ? toLocalDateTimeInput(e.event_date) : '');
          setDeadline(e.deadline ? toLocalDateTimeInput(e.deadline) : '');
          setNotifTiming(e.notification_timing ?? []);
          setStatus(e.status);
          setLinkOnly(e.link_only ?? false);
          setScheduleMode(e.schedule_mode ?? 'normal');
          const cd = e.candidate_dates ?? [];
          if (cd.length > 0) {
            setStartDate(cd[0]);
            setEndDate(cd[cd.length - 1]);
          }
          const own = e.availability?.find((a) => a.user_id === e.creator_id);
          const map: Record<string, AvailabilityMark> = {};
          cd.forEach((d, i) => {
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
    const now = new Date();
    const evDate = eventDate ? new Date(eventDate) : null;
    const dlDate = deadline ? new Date(deadline) : null;
    if (scheduleMode === 'ambiguous') {
      if (!startDate) add('候補日', '候補日の開始日を入力してください');
      if (!endDate) add('候補日', '候補日の終了日を入力してください');
      if (startDate && endDate) {
        if (candidateDayCount < 1 || candidateDayCount > 7) {
          add('候補日', '候補日は開始日から終了日まで最大7日で指定してください');
        }
        if (!isEdit && startDate < tomorrowISODate()) {
          add('候補日', '候補日は現在より未来の日付を指定してください');
        }
      }
      if (!dlDate) add('回答期限', '曖昧日程モードでは回答期限を指定してください');
      if (!isEdit && dlDate && dlDate < now) {
        add('回答期限', '回答期限は現在より未来の日時を指定してください');
      }
      if (dlDate && startDate && dlDate >= new Date(`${startDate}T00:00:00`)) {
        add('回答期限', '回答期限は開始日より前に設定してください');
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
  }, [isEdit, title, eventDate, deadline, scheduleMode, startDate, endDate, candidateDayCount]);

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

  const toggleMark = (index: number) => {
    const date = candidateDates[index];
    if (!date) return;
    setMarksByDate((prev) => ({ ...prev, [date]: nextMark(prev[date] ?? '') }));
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
          deadline: deadline ? new Date(deadline).toISOString() : null,
          notification_timing: timing,
          status,
          link_only: linkOnly,
        };
        if (scheduleMode !== 'ambiguous') {
          payload.event_date = eventDate ? new Date(eventDate).toISOString() : null;
        }
        await api(`/events/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        const payload: CreateEventInput = {
          title,
          description: description || undefined,
          location: location || undefined,
          notes: notes || undefined,
          deadline: deadline ? new Date(deadline).toISOString() : undefined,
          ...(timing.length > 0 ? { notification_timing: timing } : {}),
          link_only: linkOnly,
          schedule_mode: scheduleMode,
        };
        if (scheduleMode === 'ambiguous') {
          payload.candidate_dates = candidateDates;
          payload.marks = marks;
        } else {
          payload.event_date = eventDate ? new Date(eventDate).toISOString() : undefined;
        }
        await api('/events', { method: 'POST', body: JSON.stringify(payload) });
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

      <Panel className="p-5 sm:p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          {limitReached && (
            <Info tone="danger">
              イベント数の上限（{limitInfo?.max}
              件）に達しています。新しいイベントを作成するには、既存のイベントを削除するか、完了/中止にしてください。
            </Info>
          )}

          <Field label="タイトル" required error={fieldError('タイトル')}>
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => markTouched('タイトル')}
              maxLength={200}
            />
          </Field>

          <Field label="説明">
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={5000}
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="場所">
              <Input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={255}
              />
            </Field>
            <Field label="メモ">
              <Input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={255}
              />
            </Field>
          </div>

          <div className="border-t-[0.5px] border-ds-border pt-3">
            <Switch
              checked={scheduleMode === 'ambiguous'}
              onChange={(checked) => setScheduleMode(checked ? 'ambiguous' : 'normal')}
              disabled={isEdit}
              label="曖昧日程モード"
              description="複数の候補日から出欠を集めて最適な日程を決めます。作成後は変更できません。"
            />
          </div>

          {scheduleMode === 'ambiguous' ? (
            <>
              {isEdit ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="候補日">
                    <div className="text-sm text-ds-text">
                      {candidateDates.map(formatCandidateDateLong).join('、')}
                    </div>
                  </Field>
                  <Field label="回答期限" error={fieldError('回答期限')}>
                    <Input
                      type="datetime-local"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      onBlur={() => markTouched('回答期限')}
                    />
                  </Field>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="候補日（開始）" required error={fieldError('候補日')}>
                      <Input
                        type="date"
                        value={startDate}
                        min={tomorrowISODate()}
                        onChange={(e) => setStartDate(e.target.value)}
                        onBlur={() => markTouched('候補日')}
                      />
                    </Field>
                    <Field label="候補日（終了）" required error={fieldError('候補日')}>
                      <Input
                        type="date"
                        value={endDate}
                        min={startDate || tomorrowISODate()}
                        onChange={(e) => setEndDate(e.target.value)}
                        onBlur={() => markTouched('候補日')}
                      />
                    </Field>
                  </div>
                  <Field label="回答期限" required error={fieldError('回答期限')}>
                    <Input
                      type="datetime-local"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      onBlur={() => markTouched('回答期限')}
                    />
                  </Field>
                  <Field label="自分の回答（タップで切り替え）">
                    <div className="space-y-1.5">
                      {candidateDates.map((d, i) => (
                        <div key={d} className="flex items-center gap-3">
                          <span className="w-40 shrink-0 text-sm text-ds-text">
                            {formatCandidateDateLong(d)}
                          </span>
                          <button
                            type="button"
                            aria-label={`${formatCandidateDateLong(d)}：現在${markSymbol(marks[i] ?? '') || '未回答'}。タップで変更`}
                            onClick={() => toggleMark(i)}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-ds-md border-[0.5px] border-ds-border bg-ds-surface text-base font-bold transition-colors hover:bg-ds-surface-hover"
                          >
                            <span className={markTextClass(marks[i] ?? '')}>
                              {markSymbol(marks[i] ?? '') || '・'}
                            </span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </Field>
                </>
              )}
            </>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="予定日" error={fieldError('予定日')}>
                <Input
                  type="datetime-local"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  onBlur={() => markTouched('予定日')}
                />
              </Field>
              <Field label="回答期限" error={fieldError('回答期限')}>
                <Input
                  type="datetime-local"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  onBlur={() => markTouched('回答期限')}
                />
              </Field>
            </div>
          )}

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

          <div className="border-t-[0.5px] border-ds-border pt-3">
            <Switch
              checked={linkOnly}
              onChange={setLinkOnly}
              label="リンクでのみ公開する"
              description="オンにすると募集中一覧に表示されず、リンクを知っている人のみ参加できます"
            />
          </div>

          {isEdit && (
            <Field label="ステータス">
              <Tabs items={statusTabs} value={status} onChange={setStatus} variant="segmented" />
            </Field>
          )}

          {error && <Info tone="danger">{error}</Info>}

          <div className="flex gap-2 pt-3">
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
      </Panel>
    </PageContainer>
  );
}
