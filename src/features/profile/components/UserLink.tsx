import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '@features/auth/hooks/useAuth';
import { Avatar } from '@design-system/index';
import { cn } from '@design-system/lib/cn';

interface UserLinkProps {
  user: { id?: string; name?: string | null; avatar_url?: string | null } | null | undefined;
  showAvatar?: boolean;
  avatarSize?: 'sm' | 'md' | 'lg';
  className?: string;
  children?: ReactNode;
}

export function UserLink({
  user,
  showAvatar = true,
  avatarSize = 'sm',
  className,
  children,
}: UserLinkProps) {
  const { user: viewer } = useAuth();
  const name = user?.name || 'Unknown';
  const baseClass = cn(
    'inline-flex min-w-0 items-center gap-2.5',
    className ?? 'text-sm font-medium text-ds-text',
  );
  const content = (
    <>
      {showAvatar && <Avatar src={user?.avatar_url} name={user?.name} size={avatarSize} />}
      <span className="min-w-0 truncate">{name}</span>
      {children}
    </>
  );
  if (!viewer || !user?.id) {
    return <span className={baseClass}>{content}</span>;
  }
  return (
    <Link
      to={`/users/${encodeURIComponent(user.id)}`}
      className={cn(
        baseClass,
        'underline-offset-2 hover:text-ds-text-strong hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-focus',
      )}
    >
      {content}
    </Link>
  );
}
