import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@shared/api/client';
import { PARTICIPANT_STATUS, SCHEDULE_MODE } from '@shared/constants';
import type { Event, EventLimitInfo } from '@shared/types';
import {
  Badge,
  type BadgeTone,
  Button,
  ButtonLink,
  PageContainer,
  PageHeader,
  Pagination,
  Panel,
  Spinner,
  Tabs,
} from '@design-system/index';
import { useMediaQuery } from '@shared/hooks/useMediaQuery';
import { UserLink } from '@features/profile/components/UserLink';
import { formatDateOnly, getEventStatus } from '../lib/schedule';

function getUserStatus(status: string): { label: string; tone: BadgeTone } {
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

const PAGE_SIZE = 5;

export function HomePage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selectedTab, setSelectedTab] = useState('recruiting');
  const [limitInfo, setLimitInfo] = useState<EventLimitInfo | null>(null);
  const [pendingFinalizeCount, setPendingFinalizeCount] = useState(0);
  const isWide = useMediaQuery('(min-width: 500px)');

  const filter = selectedTab === 'participating' ? 'upcoming' : selectedTab;
  const participating = selectedTab === 'participating';
  const filterTabs = [
    { value: 'recruiting', label: '募集中' },
    ...(pendingFinalizeCount > 0 ? [{ value: 'needs_finalize', label: '要確定' }] : []),
    { value: 'confirmed', label: '日程確定' },
    { value: 'past', label: isWide ? '過去のスケジュール' : '過去' },
    { value: 'participating', label: '参加中' },
  ];

  useEffect(() => {
    let active = true;
    setLoading(true);

    api<{
      events: Event[];
      total_count: number;
      event_limit?: EventLimitInfo;
      pending_finalize_count?: number;
    }>(`/events?page=${page}&limit=${PAGE_SIZE}&filter=${filter}&participating=${participating}`)
      .then((res) => {
        if (!active) return;
        const pending = res.pending_finalize_count || 0;
        setPendingFinalizeCount(pending);
        if (selectedTab === 'needs_finalize' && pending === 0) {
          setSelectedTab('recruiting');
          setPage(1);
          return;
        }
        setEvents(res.events || []);
        setTotal(res.total_count || 0);
        setLimitInfo(res.event_limit || null);
      })
      .catch(() => {
        if (!active) return;
        setEvents([]);
        setTotal(0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, filter, participating, selectedTab]);

  const isLimitReached = Boolean(
    limitInfo && limitInfo.max > 0 && limitInfo.current >= limitInfo.max,
  );

  return (
    <PageContainer>
      <PageHeader
        title="イベント一覧"
        actions={
          isLimitReached ? (
            <div
              className="relative inline-block"
              title={`イベント数の上限（${limitInfo?.max}件）に達しています`}
            >
              <Button variant="primary" disabled>
                新規イベント
              </Button>
            </div>
          ) : (
            <ButtonLink to="/events/new">新規イベント</ButtonLink>
          )
        }
      />

      <div className="mb-4">
        <Tabs
          items={filterTabs}
          value={selectedTab}
          onChange={(val) => {
            setSelectedTab(val);
            setPage(1);
          }}
          variant="segmented"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : events.length === 0 ? (
        <Panel className="p-8 text-center text-sm text-ds-text-muted">イベントがありません</Panel>
      ) : (
        <div className="space-y-3">
          {events.map((event) => {
            const statusInfo = getEventStatus(event);
            return (
              <Panel
                key={event.id}
                className="p-4 transition-colors hover:border-ds-border-strong"
              >
                <Link
                  to={`/events/${event.id}`}
                  className="group block transition-opacity hover:opacity-90"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-ds-text group-hover:text-ds-text-strong">
                        {event.title}
                      </h2>
                      {event.location && (
                        <p className="mt-1 text-sm text-ds-text-muted">場所: {event.location}</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ds-text-muted">
                        {event.deadline && <span>期限: {formatDate(event.deadline)}</span>}
                        {event.event_date && (
                          <span>
                            予定日:{' '}
                            {event.schedule_mode === SCHEDULE_MODE.AMBIGUOUS && event.finalized_at
                              ? formatDateOnly(event.event_date)
                              : formatDate(event.event_date)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      {event.current_user_status && (
                        <Badge tone={getUserStatus(event.current_user_status).tone}>
                          {getUserStatus(event.current_user_status).label}
                        </Badge>
                      )}
                      <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                    </div>
                  </div>
                </Link>
                {event.creator && (
                  <div className="mt-2 flex items-center gap-1 text-xs text-ds-text-muted">
                    <span>作成者:</span>
                    <UserLink
                      user={event.creator}
                      showAvatar={false}
                      className="text-xs font-normal text-ds-text-muted"
                    />
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      )}

      {total > PAGE_SIZE && (
        <div className="mt-6">
          <Pagination
            total={total}
            page={page}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            showPageNumbers
          />
        </div>
      )}
    </PageContainer>
  );
}
