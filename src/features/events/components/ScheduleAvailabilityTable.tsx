import { Avatar, Badge } from '@design-system/index';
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
    a.user_id === currentUserId ? ownMarks : a.marks,
  );
  const bestSet = computeBestDates(dates, markRows);

  return (
    <div className="overflow-x-auto rounded-ds-lg border-[0.5px] border-ds-border bg-ds-surface sm:max-h-[70vh] sm:overflow-y-auto">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 top-0 z-30 min-w-[132px] border-b-[0.5px] border-r-[0.5px] border-ds-border bg-ds-surface-hover px-3 py-2.5 text-left text-xs font-medium text-ds-text-muted">
              参加者
            </th>
            {dates.map((d) => {
              const isBest = bestSet.has(d);
              return (
                <th
                  key={d}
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
            const marks = isOwn ? ownMarks : a.marks;
            return (
              <tr key={a.id}>
                <td className="sticky left-0 z-10 border-b-[0.5px] border-r-[0.5px] border-ds-border bg-ds-surface px-3 py-2">
                  <div className="flex items-center gap-2">
                    <Avatar src={user?.avatar} name={user?.name} size="sm" />
                    <span className="truncate text-sm font-medium text-ds-text">
                      {user?.name ?? 'Unknown'}
                    </span>
                    {isCreator && <Badge tone="neutral">作成者</Badge>}
                  </div>
                </td>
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
                          aria-label={`${formatCandidateDate(d)} の回答を変更`}
                          onClick={() => onToggleOwnMark(i)}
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
  );
}
