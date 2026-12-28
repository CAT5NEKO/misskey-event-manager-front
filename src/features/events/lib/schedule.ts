import type { BadgeTone } from '@design-system/index';
import { EVENT_STATUS, SCHEDULE_MODE } from '@shared/constants';
import type { AvailabilityMark, Event } from '@shared/types';

export const MARK_ORDER: AvailabilityMark[] = ['', 'o', 't', 'x'];

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

export function nextMark(mark: AvailabilityMark): AvailabilityMark {
  const i = MARK_ORDER.indexOf(mark);
  return MARK_ORDER[(i + 1) % MARK_ORDER.length];
}

export function markSymbol(mark: AvailabilityMark): string {
  if (mark === 'o') return '〇';
  if (mark === 't') return '△';
  if (mark === 'x') return '×';
  return '';
}

export function markTextClass(mark: AvailabilityMark): string {
  if (mark === 'o') return 'text-ds-success-text';
  if (mark === 't') return 'text-ds-warning-text';
  if (mark === 'x') return 'text-ds-danger-text';
  return 'text-ds-text-muted';
}

export function toISODate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISODate(): string {
  return toISODate(new Date());
}

export function tomorrowISODate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return toISODate(d);
}

function parseDate(dateStr: string): Date | null {
  const d = new Date(`${dateStr}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatCandidateDate(dateStr: string): string {
  const d = parseDate(dateStr);
  if (!d) return dateStr;
  return `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAYS[d.getDay()]})`;
}

export function formatCandidateDateLong(dateStr: string): string {
  const d = parseDate(dateStr);
  if (!d) return dateStr;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日(${WEEKDAYS[d.getDay()]})`;
}

export function formatDateOnly(iso: string): string {
  const d = parseDate(iso.slice(0, 10));
  if (!d) return iso;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日(${WEEKDAYS[d.getDay()]})`;
}

export function computeBestDates(
  candidateDates: string[],
  marksList: AvailabilityMark[][],
): Set<string> {
  const n = candidateDates.length;
  const scores = new Array(n).fill(0);
  for (const marks of marksList) {
    for (let i = 0; i < n && i < marks.length; i++) {
      const m = marks[i];
      scores[i] += m === 'o' ? 1 : m === 't' ? 0.5 : 0;
    }
  }
  const max = scores.reduce((a, b) => Math.max(a, b), 0);
  const set = new Set<string>();
  if (max <= 0) return set;
  scores.forEach((s, i) => {
    if (s === max) set.add(candidateDates[i]);
  });
  return set;
}

export function generateCandidateDates(start: string, end: string, maxDays?: number): string[] {
  const startD = parseDate(start);
  const endD = parseDate(end);
  if (!startD || !endD) return [];
  const out: string[] = [];
  const cursor = new Date(startD);
  while (cursor.getTime() <= endD.getTime()) {
    if (maxDays !== undefined && out.length >= maxDays) break;
    out.push(toISODate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

export const MAX_CANDIDATE_DATES = 31;

export function sortCandidateDates(dates: string[]): string[] {
  return Array.from(new Set(dates.filter(Boolean))).sort();
}

export function mergeCandidateDates(current: string[], additions: string[]): string[] {
  return sortCandidateDates([...current, ...additions]);
}

export function removeCandidateDate(current: string[], date: string): string[] {
  return current.filter((d) => d !== date);
}

export function earliestCandidateDate(dates: string[]): string | null {
  const sorted = sortCandidateDates(dates);
  return sorted[0] ?? null;
}

export function candidateDatesEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((d, i) => d === b[i]);
}

export interface CandidateMonthGroup {
  key: string;
  label: string;
  dates: string[];
}

export function groupCandidateDatesByMonth(dates: string[]): CandidateMonthGroup[] {
  const groups = new Map<string, string[]>();
  for (const d of sortCandidateDates(dates)) {
    const key = d.slice(0, 7);
    const list = groups.get(key) ?? [];
    list.push(d);
    groups.set(key, list);
  }
  return Array.from(groups.entries()).map(([key, list]) => {
    const [year, month] = key.split('-');
    return {
      key,
      label: `${Number(year)}年${Number(month)}月`,
      dates: list,
    };
  });
}

type EventStatusSource = Pick<
  Event,
  'status' | 'schedule_mode' | 'event_date' | 'deadline' | 'finalized_at'
>;

export function effectiveExpiry(event: EventStatusSource): string | null {
  if (event.schedule_mode === SCHEDULE_MODE.AMBIGUOUS) {
    if (event.finalized_at) return event.event_date;
    return null;
  }
  return event.deadline ?? event.event_date;
}

export function isEventExpired(event: EventStatusSource): boolean {
  if (event.status !== EVENT_STATUS.ACTIVE) return true;
  const expiry = effectiveExpiry(event);
  return Boolean(expiry && new Date(expiry) < new Date());
}

export type EventPhase =
  'recruiting' | 'needs_finalize' | 'confirmed' | 'past' | 'cancelled' | 'postponed';

export function eventPhase(event: EventStatusSource, now: Date = new Date()): EventPhase {
  if (event.status === EVENT_STATUS.CANCELLED) return 'cancelled';
  if (event.status === EVENT_STATUS.COMPLETED) return 'past';
  if (event.status === EVENT_STATUS.POSTPONED) return 'postponed';
  const nowTime = now.getTime();
  const deadline = event.deadline ? new Date(event.deadline) : null;
  const eventDate = event.event_date ? new Date(event.event_date) : null;
  const deadlinePassed = Boolean(deadline && deadline.getTime() <= nowTime);
  const eventDatePassed = Boolean(eventDate && eventDate.getTime() <= nowTime);

  if (event.schedule_mode === SCHEDULE_MODE.AMBIGUOUS) {
    if (!event.finalized_at) {
      return deadlinePassed ? 'needs_finalize' : 'recruiting';
    }
    return eventDate && eventDatePassed ? 'past' : 'confirmed';
  }

  if (eventDate) {
    if (eventDatePassed) return 'past';
    return deadlinePassed ? 'confirmed' : 'recruiting';
  }
  if (deadlinePassed) return 'past';
  return 'recruiting';
}

export function getEventStatus(
  event: EventStatusSource,
  now: Date = new Date(),
): { label: string; tone: BadgeTone } {
  const phase = eventPhase(event, now);
  if (phase === 'cancelled') return { label: '中止', tone: 'danger' };
  if (phase === 'postponed') return { label: '延期', tone: 'warning' };
  if (phase === 'past') return { label: '終了', tone: 'neutral' };
  if (phase === 'needs_finalize') return { label: '回答期限切れ', tone: 'warning' };
  if (phase === 'confirmed') return { label: '日程確定', tone: 'info' };
  return { label: '募集中', tone: 'neutral' };
}
