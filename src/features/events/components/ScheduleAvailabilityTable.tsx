import { useEffect, useRef, useState } from 'react';
import { Badge } from '@design-system/index';
import { UserLink } from '@features/profile/components/UserLink';
import { cn } from '@design-system/lib/cn';
import type { AvailabilityMark, Event } from '@shared/types';
import { computeBestDates, formatCandidateDate, markSymbol, markTextClass } from '../lib/schedule';

interface ScheduleAvailabilityTableProps {
  event: Event;
  currentUserId: string;
  ownMarks: AvailabilityMark[];
  editable: boolean;
  onToggleOwnMark: (index: number) => void;
}

export function ScheduleAvailabilityTable({
  event,
  currentUserId,
  ownMarks,
  editable,
  onToggleOwnMark,
}: ScheduleAvailabilityTableProps) {
  const userMap = new Map<string, { name: string; avatar: string | null }>();
  if (event.creator) {
    userMap.set(event.creator.id, { name: event.creator.name, avatar: event.creator.avatar_url });
  }
  event.participants?.forEach((p) => {
    if (p.user) userMap.set(p.user.id, { name: p.user.name, avatar: p.user.avatar_url });
  });

  const dates = event.candidate_dates ?? [];
  const markRows = (event.availability ?? []).map((a) =>
    a.user_id === currentUserId ? ownMarks : (a.marks ?? []),
  );
  const bestSet = computeBestDates(dates, markRows);

  const scrollRef = useRef<HTMLDivElement>(null);
  const lastScrollAtRef = useRef(0);
  const lastLeftRef = useRef(0);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollHint = () => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  };

  useEffect(() => {
    updateScrollHint();
    const el = scrollRef.current;
    const ro =
      el && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => updateScrollHint())
        : undefined;
    ro?.observe(el as Element);
    window.addEventListener('resize', updateScrollHint);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateScrollHint);
    };
  }, [dates.length, event.availability?.length]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (el && Math.abs(el.scrollLeft - lastLeftRef.current) > 0) {
      lastScrollAtRef.current = performance.now();
      lastLeftRef.current = el.scrollLeft;
    }
    updateScrollHint();
  };

  const handleCellClick = (index: number) => {
    if (performance.now() - lastScrollAtRef.current < 250) return;
    onToggleOwnMark(index);
  };

  return (
    <div className="relative">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="overflow-x-auto rounded-ds-lg border-[0.5px] border-ds-border bg-ds-surface sm:max-h-[70vh] sm:overflow-y-auto"
      >
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 top-0 z-30 min-w-[104px] border-b-[0.5px] border-r-[0.5px] border-ds-border bg-ds-surface-hover px-2 py-2.5 text-left text-xs font-medium text-ds-text-muted sm:min-w-[132px] sm:px-3"
              >
                参加者
              </th>
              {dates.map((d) => {
                const isBest = bestSet.has(d);
                return (
                  <th
                    key={d}
                    scope="col"
                    className={cn(
                      'sticky top-0 z-20 min-w-[64px] border-b-[0.5px] border-ds-border px-2 py-2.5 text-center text-xs font-medium',
                      isBest
                        ? 'bg-ds-accent-subtle-solid text-ds-success-text'
                        : 'bg-ds-surface-hover text-ds-text-muted',
                    )}
                  >
                    <span className="block whitespace-nowrap">{formatCandidateDate(d)}</span>
                    {isBest && <span className="mt-0.5 block text-[10px]">最適</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {(event.availability ?? []).map((a) => {
              const user = userMap.get(a.user_id);
              const isOwn = a.user_id === currentUserId;
              const isCreator = a.user_id === event.creator_id;
              const marks = isOwn ? ownMarks : (a.marks ?? []);
              return (
                <tr key={a.id}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 border-b-[0.5px] border-r-[0.5px] border-ds-border bg-ds-surface px-2 py-2 text-left font-normal sm:px-3"
                  >
                    <div className="flex items-center gap-2">
                      <UserLink
                        user={
                          user
                            ? { id: a.user_id, name: user.name, avatar_url: user.avatar }
                            : null
                        }
                      >
                        {isCreator && <Badge tone="neutral">作成者</Badge>}
                      </UserLink>
                    </div>
                  </th>
                  {dates.map((d, i) => {
                    const isBest = bestSet.has(d);
                    const mark = marks[i] ?? '';
                    const cell = isOwn && editable;
                    return (
                      <td
                        key={d}
                        className={cn(
                          'border-b-[0.5px] border-ds-border p-0 text-center',
                          isBest && 'bg-ds-accent-subtle',
                        )}
                      >
                        {cell ? (
                          <button
                            type="button"
                            aria-label={`${formatCandidateDate(d)}：現在${markSymbol(mark) || '未回答'}。タップで変更`}
                            onClick={() => handleCellClick(i)}
                            className="flex h-11 w-full items-center justify-center text-base font-bold transition-colors hover:bg-ds-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ds-focus"
                          >
                            <span className={markTextClass(mark)}>{markSymbol(mark) || '・'}</span>
                          </button>
                        ) : (
                          <div className="flex h-11 items-center justify-center text-base font-bold">
                            <span className={markTextClass(mark)}>{markSymbol(mark)}</span>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {canScrollRight && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-30 w-8 rounded-r-ds-lg bg-gradient-to-l from-ds-surface to-transparent"
        />
      )}
    </div>
  );
}
