import type { BadgeTone } from '@design-system/index';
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

export function generateCandidateDates(start: string, end: string, maxDays = 7): string[] {
  const startD = parseDate(start);
  const endD = parseDate(end);
  if (!startD || !endD) return [];
  const out: string[] = [];
  const cursor = new Date(startD);
  while (cursor.getTime() <= endD.getTime() && out.length < maxDays) {
    out.push(toISODate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

export function countDaysInclusive(start: string, end: string): number {
  const startD = parseDate(start);
  const endD = parseDate(end);
  if (!startD || !endD) return 0;
  const diff = Math.round((endD.getTime() - startD.getTime()) / 86400000);
  if (diff < 0) return 0;
  return diff + 1;
}

export function effectiveExpiry(event: Event): string | null {
  if (event.schedule_mode === 'ambiguous') {
    if (event.finalized_at) return event.event_date;
    return null;
  }
  return event.deadline ?? event.event_date;
}

export function isEventExpired(event: Event): boolean {
  if (event.status !== 'active') return true;
  const expiry = effectiveExpiry(event);
  return Boolean(expiry && new Date(expiry) < new Date());
}

export function getEventStatus(event: Event): { label: string; tone: BadgeTone } {
  if (event.status === 'cancelled') return { label: '中止', tone: 'danger' };
  if (event.status === 'completed') return { label: '終了', tone: 'neutral' };
  if (event.schedule_mode === 'ambiguous' && event.finalized_at) {
    return isEventExpired(event)
      ? { label: '終了', tone: 'neutral' }
      : { label: '開催予定', tone: 'info' };
  }
  if (isEventExpired(event)) return { label: '期限切れ', tone: 'warning' };
  return { label: '募集中', tone: 'neutral' };
}
