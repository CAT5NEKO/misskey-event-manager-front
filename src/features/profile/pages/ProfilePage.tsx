import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { IconArrowLeft, IconExternalLink } from '@tabler/icons-react';
import { api } from '@shared/api/client';
import type { ProfileEvent, UserProfile } from '@shared/types';
import { formatDateOnly, getEventStatus } from '@features/events/lib/schedule';
import {
  Avatar,
  Badge,
  ButtonLink,
  PageContainer,
  Pagination,
  Panel,
  Spinner,
} from '@design-system/index';

interface ProfileEventSectionProps {
  title: string;
  events: ProfileEvent[];
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  emptyMessage: string;
}

function formatProfileEventDate(event: ProfileEvent): string | null {
  if (event.event_date) {
    return `予定日: ${formatDateOnly(event.event_date)}`;
  }
  if (event.deadline) {
    return `回答期限: ${formatDateOnly(event.deadline)}`;
  }
  return null;
}

function ProfileEventSection({
  title,
  events,
  total,
  page,
  pageSize,
  onPageChange,
  emptyMessage,
}: ProfileEventSectionProps) {
  return (
    <Panel className="mt-6 p-5 sm:p-6">
      <h2 className="text-base font-bold text-ds-text">{title}</h2>
      {events.length === 0 ? (
        <p className="mt-3 text-sm text-ds-text-muted">{emptyMessage}</p>
      ) : (
        <div className="mt-3 space-y-2">
          {events.map((event) => {
            const statusInfo = getEventStatus(event);
            const dateLabel = formatProfileEventDate(event);
            return (
              <Link
                key={event.id}
                to={`/events/${event.id}`}
                className="block rounded-ds-md border-[0.5px] border-ds-border p-3 transition-colors hover:border-ds-border-strong hover:bg-ds-surface-hover"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ds-text">{event.title}</p>
                    {dateLabel && <p className="mt-1 text-xs text-ds-text-muted">{dateLabel}</p>}
                  </div>
                  <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                </div>
              </Link>
            );
          })}
        </div>
      )}
      {total > pageSize && (
        <Pagination
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={onPageChange}
          showPageNumbers
          className="mt-4"
        />
      )}
    </Panel>
  );
}

export function ProfilePage() {
  const { id } = useParams<{ id: string }>();
  const profileUserId = id ?? '';
  const [pages, setPages] = useState({
    userId: profileUserId,
    upcoming: 1,
    past: 1,
  });
  const upcomingPage = pages.userId === profileUserId ? pages.upcoming : 1;
  const pastPage = pages.userId === profileUserId ? pages.past : 1;
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    const params = new URLSearchParams({
      upcoming_page: String(upcomingPage),
      past_page: String(pastPage),
    });
    api<UserProfile>(`/users/${encodeURIComponent(profileUserId)}/profile?${params.toString()}`)
      .then((data) => {
        if (active) setProfile(data);
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profileUserId, upcomingPage, pastPage]);

  const handleUpcomingPageChange = (nextPage: number) => {
    setPages({ userId: profileUserId, upcoming: nextPage, past: pastPage });
  };

  const handlePastPageChange = (nextPage: number) => {
    setPages({ userId: profileUserId, upcoming: upcomingPage, past: nextPage });
  };

  if (loading) {
    return (
      <PageContainer>
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      </PageContainer>
    );
  }

  if (notFound || !profile) {
    return (
      <PageContainer>
        <Panel className="p-6 text-center sm:p-8">
          <h1 className="text-lg font-bold text-ds-text">プロフィールが見つかりません</h1>
          <p className="mt-2 text-sm text-ds-text-muted">
            ユーザーが存在しないか、プロフィールを表示できません。
          </p>
          <ButtonLink to="/" variant="secondary" className="mt-5">
            予定一覧へ
          </ButtonLink>
        </Panel>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="mb-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-sm text-ds-text-muted underline hover:text-ds-text"
        >
          <IconArrowLeft size={16} />
          <span>予定一覧に戻る</span>
        </Link>
      </div>

      <Panel className="p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <Avatar src={profile.avatar_url} name={profile.name} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-xl font-bold text-ds-text sm:text-2xl">
              {profile.name}
            </h1>
            <p className="mt-1 break-all text-sm text-ds-text-muted">
              @{profile.misskey_username}@{profile.misskey_host}
            </p>
            {profile.misskey_profile_url && (
              <a
                href={profile.misskey_profile_url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                referrerPolicy="no-referrer"
                className="mt-2 inline-flex items-center gap-1 break-all text-sm text-ds-accent underline decoration-ds-border-strong underline-offset-2 hover:text-ds-text-strong"
              >
                <IconExternalLink size={14} className="shrink-0" aria-hidden="true" />
                <span>Misskeyプロフィールを開く</span>
              </a>
            )}
          </div>
        </div>
        <div className="mt-4 border-t-[0.5px] border-ds-border pt-4">
          {profile.bio ? (
            <p className="whitespace-pre-wrap break-words text-sm text-ds-text">{profile.bio}</p>
          ) : (
            <p className="text-sm text-ds-text-muted">自己紹介文は設定されていません。</p>
          )}
        </div>
      </Panel>

      <ProfileEventSection
        title="募集中の予定"
        events={profile.upcoming_events}
        total={profile.upcoming_total}
        page={profile.upcoming_page}
        pageSize={profile.page_size}
        onPageChange={handleUpcomingPageChange}
        emptyMessage="募集中の予定はありません。"
      />
      <ProfileEventSection
        title="過去の予定"
        events={profile.past_events}
        total={profile.past_total}
        page={profile.past_page}
        pageSize={profile.page_size}
        onPageChange={handlePastPageChange}
        emptyMessage="過去の予定はありません。"
      />

      <p className="mt-4 text-xs text-ds-text-muted">
        リンク共有専用のイベントは表示されません。
      </p>
    </PageContainer>
  );
}
