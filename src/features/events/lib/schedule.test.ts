import { describe, expect, it } from 'vitest';
import type { Event } from '@shared/types';
import {
  candidateDatesEqual,
  computeBestDates,
  earliestCandidateDate,
  effectiveExpiry,
  formatCandidateDate,
  formatCandidateDateLong,
  formatDateOnly,
  generateCandidateDates,
  getEventStatus,
  groupCandidateDatesByMonth,
  isEventExpired,
  markSymbol,
  markTextClass,
  mergeCandidateDates,
  nextMark,
  removeCandidateDate,
  sortCandidateDates,
  toISODate,
  todayISODate,
  tomorrowISODate,
} from './schedule';

function makeEvent(over: Partial<Event> = {}): Event {
  return {
    id: 'e1',
    creator_id: 'u1',
    title: 't',
    description: null,
    location: null,
    notes: null,
    event_date: null,
    deadline: null,
    notification_timing: [],
    status: 'active',
    link_only: false,
    schedule_mode: 'normal',
    candidate_dates: [],
    finalized_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...over,
  };
}

const PAST = '2000-01-01T00:00:00Z';
const FUTURE = '2999-01-01T00:00:00Z';

describe('nextMark', () => {
  it('cycles empty -> o -> t -> x -> empty', () => {
    expect(nextMark('')).toBe('o');
    expect(nextMark('o')).toBe('t');
    expect(nextMark('t')).toBe('x');
    expect(nextMark('x')).toBe('');
  });
});

describe('markSymbol / markTextClass', () => {
  it('maps marks to symbols', () => {
    expect(markSymbol('o')).toBe('〇');
    expect(markSymbol('t')).toBe('△');
    expect(markSymbol('x')).toBe('×');
    expect(markSymbol('')).toBe('');
  });

  it('maps marks to distinct text classes', () => {
    expect(markTextClass('o')).toBe('text-ds-success-text');
    expect(markTextClass('t')).toBe('text-ds-warning-text');
    expect(markTextClass('x')).toBe('text-ds-danger-text');
    expect(markTextClass('')).toBe('text-ds-text-muted');
  });
});

describe('toISODate / today / tomorrow', () => {
  it('pads to YYYY-MM-DD', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toISODate(new Date(2026, 11, 31))).toBe('2026-12-31');
  });

  it('tomorrow is exactly one day after today', () => {
    const base = new Date(`${todayISODate()}T00:00:00`);
    base.setDate(base.getDate() + 1);
    expect(tomorrowISODate()).toBe(toISODate(base));
    expect(tomorrowISODate()).not.toBe(todayISODate());
  });
});

describe('generateCandidateDates', () => {
  it('returns inclusive range', () => {
    expect(generateCandidateDates('2026-12-01', '2026-12-03')).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ]);
  });

  it('does not cap a long range by default', () => {
    const out = generateCandidateDates('2026-12-01', '2026-12-31');
    expect(out).toHaveLength(31);
    expect(out[0]).toBe('2026-12-01');
    expect(out[30]).toBe('2026-12-31');
  });

  it('still supports an explicit cap', () => {
    const out = generateCandidateDates('2026-12-01', '2026-12-31', 7);
    expect(out).toHaveLength(7);
    expect(out[6]).toBe('2026-12-07');
  });

  it('returns empty for invalid or reversed ranges', () => {
    expect(generateCandidateDates('2026-12-05', '2026-12-01')).toEqual([]);
    expect(generateCandidateDates('', '2026-12-01')).toEqual([]);
    expect(generateCandidateDates('2026-12-01', 'not-a-date')).toEqual([]);
  });
});

describe('candidate date set helpers', () => {
  it('sorts and deduplicates', () => {
    expect(sortCandidateDates(['2027-01-10', '2026-12-20', '2027-01-10'])).toEqual([
      '2026-12-20',
      '2027-01-10',
    ]);
  });

  it('merges without losing existing dates', () => {
    expect(mergeCandidateDates(['2026-12-20'], ['2026-12-20', '2026-12-27', '2027-01-10'])).toEqual(
      ['2026-12-20', '2026-12-27', '2027-01-10'],
    );
  });

  it('removes a date', () => {
    expect(removeCandidateDate(['2026-12-20', '2026-12-27'], '2026-12-20')).toEqual(['2026-12-27']);
  });

  it('finds the earliest date regardless of order', () => {
    expect(earliestCandidateDate(['2027-01-10', '2026-12-20'])).toBe('2026-12-20');
    expect(earliestCandidateDate([])).toBeNull();
  });

  it('compares candidate dates', () => {
    expect(candidateDatesEqual(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(candidateDatesEqual(['a', 'b'], ['b', 'a'])).toBe(false);
    expect(candidateDatesEqual(['a'], ['a', 'b'])).toBe(false);
  });

  it('groups by month in ascending order', () => {
    expect(groupCandidateDatesByMonth(['2027-01-10', '2026-12-27', '2026-12-20'])).toEqual([
      { key: '2026-12', label: '2026年12月', dates: ['2026-12-20', '2026-12-27'] },
      { key: '2027-01', label: '2027年1月', dates: ['2027-01-10'] },
    ]);
  });
});

describe('effectiveExpiry', () => {
  it('uses deadline, else event_date, for normal events', () => {
    expect(effectiveExpiry(makeEvent({ deadline: FUTURE, event_date: PAST }))).toBe(FUTURE);
    expect(effectiveExpiry(makeEvent({ deadline: null, event_date: PAST }))).toBe(PAST);
    expect(effectiveExpiry(makeEvent())).toBeNull();
  });

  it('never expires an unfinalized ambiguous event', () => {
    expect(
      effectiveExpiry(
        makeEvent({ schedule_mode: 'ambiguous', deadline: PAST, finalized_at: null }),
      ),
    ).toBeNull();
  });

  it('uses finalized event_date for finalized ambiguous events', () => {
    expect(
      effectiveExpiry(
        makeEvent({
          schedule_mode: 'ambiguous',
          finalized_at: '2026-12-01T00:00:00Z',
          event_date: PAST,
        }),
      ),
    ).toBe(PAST);
  });
});

describe('isEventExpired', () => {
  it('is expired for any non-active status', () => {
    expect(isEventExpired(makeEvent({ status: 'cancelled', deadline: FUTURE }))).toBe(true);
    expect(isEventExpired(makeEvent({ status: 'completed' }))).toBe(true);
  });

  it('follows the effective expiry for normal events', () => {
    expect(isEventExpired(makeEvent({ deadline: PAST }))).toBe(true);
    expect(isEventExpired(makeEvent({ deadline: FUTURE }))).toBe(false);
  });

  it('never expires unfinalized ambiguous even with past deadline', () => {
    expect(
      isEventExpired(makeEvent({ schedule_mode: 'ambiguous', deadline: PAST, finalized_at: null })),
    ).toBe(false);
  });

  it('uses event_date for finalized ambiguous', () => {
    expect(
      isEventExpired(
        makeEvent({
          schedule_mode: 'ambiguous',
          finalized_at: '2026-12-01T00:00:00Z',
          event_date: PAST,
        }),
      ),
    ).toBe(true);
    expect(
      isEventExpired(
        makeEvent({
          schedule_mode: 'ambiguous',
          finalized_at: '2026-12-01T00:00:00Z',
          event_date: FUTURE,
        }),
      ),
    ).toBe(false);
  });
});

describe('getEventStatus', () => {
  it('prioritizes cancelled/completed', () => {
    expect(getEventStatus(makeEvent({ status: 'cancelled' })).label).toBe('中止');
    expect(getEventStatus(makeEvent({ status: 'completed' })).label).toBe('終了');
  });

  it('labels finalized ambiguous as 開催予定/終了 by event_date', () => {
    expect(
      getEventStatus(
        makeEvent({
          schedule_mode: 'ambiguous',
          finalized_at: '2026-12-01T00:00:00Z',
          event_date: FUTURE,
        }),
      ).label,
    ).toBe('開催予定');
    expect(
      getEventStatus(
        makeEvent({
          schedule_mode: 'ambiguous',
          finalized_at: '2026-12-01T00:00:00Z',
          event_date: PAST,
        }),
      ).label,
    ).toBe('終了');
  });

  it('unfinalized ambiguous past-deadline stays 募集中 (not 期限切れ)', () => {
    expect(
      getEventStatus(makeEvent({ schedule_mode: 'ambiguous', deadline: PAST, finalized_at: null }))
        .label,
    ).toBe('募集中');
  });

  it('normal events are 期限切れ after expiry, 募集中 otherwise', () => {
    expect(getEventStatus(makeEvent({ deadline: PAST })).label).toBe('期限切れ');
    expect(getEventStatus(makeEvent({ deadline: FUTURE })).label).toBe('募集中');
  });
});

describe('computeBestDates', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-03'];

  it('uses o=1, t=0.5, x=0 and highlights the max (ties included)', () => {
    expect([...computeBestDates(dates, [['o', 't', 'x']])]).toEqual(['2026-12-01']);
    expect([...computeBestDates(dates, [['o', 'o', 'x']])]).toEqual(['2026-12-01', '2026-12-02']);
    expect([...computeBestDates(dates, [['t', 't', 't']])]).toEqual(dates);
  });

  it('returns empty set when max score is zero', () => {
    expect(computeBestDates(dates, [['x', '', 'x']]).size).toBe(0);
    expect(computeBestDates(dates, []).size).toBe(0);
  });

  it('ignores indices beyond a short marks row', () => {
    expect([...computeBestDates(['2026-12-01', '2026-12-02'], [['o']])]).toEqual(['2026-12-01']);
  });
});

describe('date formatting (timezone-stable)', () => {
  it('formats candidate dates with weekday', () => {
    expect(formatCandidateDate('2026-12-03')).toBe('12/3(木)');
    expect(formatCandidateDate('2026-01-05')).toBe('1/5(月)');
  });

  it('formats long candidate dates with year and weekday', () => {
    expect(formatCandidateDateLong('2026-12-03')).toBe('2026年12月3日(木)');
    expect(formatCandidateDateLong('2027-01-09')).toBe('2027年1月9日(土)');
  });

  it('formats date-only from a timestamp regardless of time/offset', () => {
    expect(formatDateOnly('2026-12-03T23:59:59+09:00')).toBe('2026年12月3日(木)');
    expect(formatDateOnly('2026-12-03T00:00:00Z')).toBe('2026年12月3日(木)');
  });

  it('returns the raw value for unparseable input', () => {
    expect(formatDateOnly('not-a-date')).toBe('not-a-date');
    expect(formatCandidateDate('not-a-date')).toBe('not-a-date');
  });
});

describe('range across calendar boundaries', () => {
  it('generates candidate dates across a month boundary', () => {
    expect(generateCandidateDates('2026-01-30', '2026-02-02')).toEqual([
      '2026-01-30',
      '2026-01-31',
      '2026-02-01',
      '2026-02-02',
    ]);
  });

  it('generates candidate dates across a year boundary', () => {
    expect(generateCandidateDates('2026-12-30', '2027-01-01')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
    ]);
  });
});

describe('DST-crossing ranges', () => {
  it('generates every calendar day across a spring-forward date', () => {
    expect(generateCandidateDates('2026-03-07', '2026-03-09')).toEqual([
      '2026-03-07',
      '2026-03-08',
      '2026-03-09',
    ]);
  });

  it('generates every calendar day across a fall-back date', () => {
    expect(generateCandidateDates('2026-10-31', '2026-11-02')).toEqual([
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
    ]);
  });
});
