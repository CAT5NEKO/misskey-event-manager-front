import { useEffect, useMemo, useRef, useState } from 'react';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { Button, Field } from '@design-system/index';
import { cn } from '@design-system/lib/cn';
import { DateTimeField } from './DateTimeField';
import {
  formatCandidateDate,
  formatCandidateDateLong,
  generateCandidateDates,
  mergeCandidateDates,
  sortCandidateDates,
  todayISODate,
} from '../lib/schedule';

interface CandidateDatePickerDialogProps {
  mode: 'calendar' | 'range';
  selected: string[];
  max: number;
  min: string;
  onClose: () => void;
  onConfirm: (next: string[]) => void;
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

function monthCells(year: number, month: number): Array<string | null> {
  const first = new Date(year, month, 1);
  const offset = first.getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const total = Math.ceil((offset + days) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const day = i - offset + 1;
    if (day < 1 || day > days) return null;
    const d = new Date(year, month, day);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
}

function CalendarPicker({
  selected,
  max,
  min,
  onClose,
  onConfirm,
}: Omit<CandidateDatePickerDialogProps, 'mode'>) {
  const initial = sortCandidateDates(selected).find((d) => d >= min) ?? min;
  const initialDate = new Date(`${initial}T00:00:00`);
  const [draft, setDraft] = useState<string[]>(() => sortCandidateDates(selected));
  const [cursor, setCursor] = useState(() => ({
    year: initialDate.getFullYear(),
    month: initialDate.getMonth(),
  }));
  const draftSet = useMemo(() => new Set(draft), [draft]);
  const today = todayISODate();
  const todayDate = new Date(`${today}T00:00:00`);
  const canPrev =
    new Date(cursor.year, cursor.month, 1) >
    new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
  const cells = useMemo(() => monthCells(cursor.year, cursor.month), [cursor]);

  const moveMonth = (delta: number) => {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  };

  const toggle = (date: string) => {
    setDraft((prev) => {
      if (prev.includes(date)) return prev.filter((d) => d !== date);
      if (prev.length >= max) return prev;
      return sortCandidateDates([...prev, date]);
    });
  };

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="前の月"
            disabled={!canPrev}
            onClick={() => moveMonth(-1)}
            className="flex h-9 w-9 items-center justify-center rounded-ds-md text-ds-text-muted hover:bg-ds-surface-hover hover:text-ds-text disabled:cursor-not-allowed disabled:opacity-30"
          >
            <IconChevronLeft size={18} aria-hidden="true" />
          </button>
          <span className="min-w-[8.5rem] text-center text-sm font-bold text-ds-text">
            {cursor.year}年{cursor.month + 1}月
          </span>
          <button
            type="button"
            aria-label="次の月"
            onClick={() => moveMonth(1)}
            className="flex h-9 w-9 items-center justify-center rounded-ds-md text-ds-text-muted hover:bg-ds-surface-hover hover:text-ds-text"
          >
            <IconChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => setCursor({ year: todayDate.getFullYear(), month: todayDate.getMonth() })}
          className="text-xs font-medium text-ds-accent-text hover:underline"
        >
          今月
        </button>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1 text-[11px] font-medium text-ds-text-muted">
            {w}
          </div>
        ))}
        {cells.map((date, i) => {
          if (!date) return <div key={`blank-${i}`} />;
          const isSelected = draftSet.has(date);
          const isPast = date < min;
          const disabled = !isSelected && (isPast || draft.length >= max);
          const isToday = date === today;
          return (
            <button
              key={date}
              type="button"
              aria-label={formatCandidateDateLong(date)}
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => toggle(date)}
              className={cn(
                'flex h-10 items-center justify-center rounded-ds-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-focus',
                isSelected
                  ? 'bg-ds-accent text-ds-on-accent'
                  : 'text-ds-text hover:bg-ds-surface-hover',
                !isSelected && isPast && 'text-ds-text-muted opacity-35',
                disabled && 'cursor-not-allowed hover:bg-transparent',
                isToday && !isSelected && 'ring-1 ring-inset ring-ds-accent',
              )}
            >
              {Number(date.slice(8, 10))}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-ds-text-muted">
        <span>
          <span className="font-bold text-ds-text">{draft.length}</span> / {max}日
        </span>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          キャンセル
        </Button>
        <Button variant="primary" onClick={() => onConfirm(sortCandidateDates(draft))}>
          決定
        </Button>
      </div>
    </>
  );
}

function RangePicker({
  selected,
  max,
  min,
  onClose,
  onConfirm,
}: Omit<CandidateDatePickerDialogProps, 'mode'>) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');

  const rangeDates = useMemo(
    () => (start && end ? generateCandidateDates(start, end, max + 1) : []),
    [start, end, max],
  );
  const next = useMemo(() => mergeCandidateDates(selected, rangeDates), [selected, rangeDates]);
  const added = next.length - selected.length;
  const overLimit = next.length > max;
  const hasPast = rangeDates.some((d) => d < min);
  const reversed = Boolean(start && end && end < start);
  const duplicateCount = rangeDates.length - added;

  const confirm = () => {
    if (rangeDates.length === 0 || overLimit || hasPast || reversed || added === 0) return;
    onConfirm(next);
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="開始日">
          <DateTimeField mode="date" value={start} min={min} onChange={setStart} />
        </Field>
        <Field label="終了日">
          <DateTimeField mode="date" value={end} min={start || min} onChange={setEnd} />
        </Field>
      </div>

      <div className="mt-4 rounded-ds-md border-[0.5px] border-ds-border bg-ds-surface-hover px-3 py-2.5 text-sm text-ds-text">
        {reversed ? (
          <span className="text-ds-danger-text">終了日は開始日以降にしてください</span>
        ) : rangeDates.length === 0 ? (
          <span className="text-ds-text-muted">開始日と終了日を選択してください</span>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span>
              {formatCandidateDate(start)} 〜 {formatCandidateDate(end)}
            </span>
            <span className="rounded-ds-full bg-ds-accent-subtle px-2 py-0.5 text-xs font-bold text-ds-accent-text">
              +{added}日
            </span>
            {duplicateCount > 0 && (
              <span className="text-xs text-ds-text-muted">追加済み: {duplicateCount}日</span>
            )}
          </div>
        )}
      </div>

      {overLimit && (
        <p className="mt-2 text-xs text-ds-danger-text">
          上限{max}日を超えるため追加できません（現在{selected.length}日）
        </p>
      )}
      {hasPast && <p className="mt-2 text-xs text-ds-danger-text">過去の日付は追加できません</p>}

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          キャンセル
        </Button>
        <Button
          variant="primary"
          disabled={rangeDates.length === 0 || overLimit || hasPast || reversed || added === 0}
          onClick={confirm}
        >
          追加
        </Button>
      </div>
    </>
  );
}

export function CandidateDatePickerDialog({
  mode,
  selected,
  max,
  min,
  onClose,
  onConfirm,
}: CandidateDatePickerDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ds-overlay p-0 sm:items-center sm:p-4"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="candidate-date-dialog-title"
        tabIndex={-1}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-ds-lg bg-ds-surface p-5 shadow-ds focus:outline-none sm:rounded-ds-lg"
      >
        <h2 id="candidate-date-dialog-title" className="text-base font-bold text-ds-text">
          {mode === 'calendar' ? '候補日を選ぶ' : '期間で追加'}
        </h2>
        <div className="mt-4">
          {mode === 'calendar' ? (
            <CalendarPicker
              selected={selected}
              max={max}
              min={min}
              onClose={onClose}
              onConfirm={onConfirm}
            />
          ) : (
            <RangePicker
              selected={selected}
              max={max}
              min={min}
              onClose={onClose}
              onConfirm={onConfirm}
            />
          )}
        </div>
      </div>
    </div>
  );
}
