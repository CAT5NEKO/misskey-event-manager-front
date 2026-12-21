import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAppName } from '@shared/hooks/useAppName';
import { AppLogo } from './AppLogo';
import { ButtonLink } from '../primitives/Button';

interface PublicLayoutProps {
  children: ReactNode;
}

export function PublicLayout({ children }: PublicLayoutProps) {
  const appName = useAppName();
  const location = useLocation();
  const redirect = encodeURIComponent(location.pathname + location.search);

  return (
    <div className="flex min-h-dvh flex-col bg-ds-bg text-ds-text">
      <header className="border-b-[0.5px] border-ds-border bg-ds-surface">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-3 px-3 sm:px-4">
          <Link to="/" className="flex min-w-0 items-center gap-2">
            <AppLogo className="h-7 w-7 shrink-0" iconClassName="h-5 w-5" />
            <span className="truncate text-sm font-bold text-ds-text">{appName}</span>
          </Link>
          <ButtonLink
            to={`/login?redirect=${redirect}`}
            variant="secondary"
            size="sm"
            className="shrink-0"
          >
            Misskeyでログイン
          </ButtonLink>
        </div>
      </header>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
