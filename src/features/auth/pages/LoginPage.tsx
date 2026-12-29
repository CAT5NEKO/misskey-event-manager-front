import { useEffect, useRef, useState } from 'react';
import { useSearchParams, useLocation, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@features/auth/hooks/useAuth';
import { STORAGE_KEYS } from '@shared/storage';
import { useAppName } from '@shared/hooks/useAppName';
import { instanceHostsMatch } from '@shared/lib/instanceHost';
import {
  AppLogo,
  Avatar,
  Button,
  Chip,
  Field,
  Info,
  Input,
  Panel,
  Spinner,
} from '@design-system/index';
import { MIAUTH_REDIRECT_KEY, sanitizeInternalRedirect } from '../lib/redirect';
import { loadKnownHosts } from '../lib/knownHosts';
import { clearPendingLoginHint, getPendingLoginHint } from '../lib/loginHint';

type LoginScreen =
  | { kind: 'form' }
  | { kind: 'loading' }
  | { kind: 'signin'; host: string; expired: boolean }
  | { kind: 'accounts'; host: string };

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const redirect = sanitizeInternalRedirect(searchParams.get('redirect'));
  const location = useLocation();
  const navigate = useNavigate();
  const isAddAccount = searchParams.get('add') === '1';
  const reason =
    searchParams.get('reason') === 'session_expired'
      ? 'セッションの有効期限が切れました'
      : (location.state as { reason?: string } | null)?.reason;
  const { login, activateAccount, sessions, user, loading: authLoading } = useAuth();
  const hasExistingSession = sessions.length > 0;

  const [hint] = useState(() => getPendingLoginHint());
  const [knownHosts] = useState(() => loadKnownHosts());
  const [host, setHost] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [screen, setScreen] = useState<LoginScreen>({ kind: 'form' });
  const autoAttemptedRef = useRef(false);
  const mountedRef = useRef(true);
  const appName = useAppName();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const accountsForHost = (targetHost: string) =>
    sessions
      .map((session, index) => ({ session, index }))
      .filter(({ session }) => instanceHostsMatch(session.host, targetHost));

  const openForm = (targetHost?: string) => {
    if (targetHost) setHost(targetHost);
    setScreen({ kind: 'form' });
  };

  const handleActivate = async (index: number, targetHost: string) => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    setScreen({ kind: 'loading' });
    const activated = await activateAccount(index);
    if (!mountedRef.current) return;
    setSubmitting(false);
    if (activated) {
      navigate(redirect ?? '/', { replace: true });
    } else {
      setScreen({ kind: 'signin', host: targetHost, expired: true });
    }
  };

  const handleCandidate = (candidateHost: string) => {
    if (submitting) return;
    setError('');
    if (isAddAccount) {
      setScreen({ kind: 'signin', host: candidateHost, expired: false });
      return;
    }
    const accounts = accountsForHost(candidateHost);
    if (accounts.length === 0) {
      setScreen({ kind: 'signin', host: candidateHost, expired: true });
      return;
    }
    if (accounts.length > 1) {
      setScreen({ kind: 'accounts', host: candidateHost });
      return;
    }
    void handleActivate(accounts[0].index, candidateHost);
  };

  useEffect(() => {
    if (authLoading || isAddAccount || hint === null || user !== null || autoAttemptedRef.current) {
      return;
    }
    const matched = knownHosts.find((entry) => instanceHostsMatch(entry.host, hint.host));
    if (!matched) {
      clearPendingLoginHint();
      return;
    }
    autoAttemptedRef.current = true;
    const accounts = accountsForHost(matched.host);
    if (accounts.length === 0) {
      setScreen({ kind: 'signin', host: matched.host, expired: true });
      return;
    }
    if (accounts.length > 1) {
      setScreen({ kind: 'accounts', host: matched.host });
      return;
    }
    setScreen({ kind: 'loading' });
    void activateAccount(accounts[0].index).then((activated) => {
      if (!mountedRef.current) return;
      if (activated) {
        navigate(redirect ?? '/', { replace: true });
      } else {
        setScreen({ kind: 'signin', host: matched.host, expired: true });
      }
    });
  }, [
    activateAccount,
    authLoading,
    hint,
    isAddAccount,
    knownHosts,
    navigate,
    redirect,
    sessions,
    user,
  ]);

  const startLogin = async (targetHost: string) => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await login(targetHost);
      localStorage.setItem(STORAGE_KEYS.MIAUTH_SESSION, res.session_id);
      localStorage.setItem(STORAGE_KEYS.MIAUTH_CSRF, res.csrf_token);
      localStorage.setItem(STORAGE_KEYS.MIAUTH_IS_ADD, isAddAccount ? '1' : '0');
      if (redirect) {
        localStorage.setItem(MIAUTH_REDIRECT_KEY, redirect);
      } else {
        localStorage.removeItem(MIAUTH_REDIRECT_KEY);
      }
      window.location.href = res.miauth_url;
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'ログインに失敗しました');
      }
    } finally {
      if (mountedRef.current) setSubmitting(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void startLogin(host);
  };

  const brand = (
    <div className="flex flex-col items-center">
      <AppLogo className="h-16 w-16 text-ds-text" iconClassName="h-9 w-9" />
      <span className="mt-4 text-2xl font-bold text-ds-text truncate max-w-full">{appName}</span>
    </div>
  );

  const renderForm = () => (
    <>
      {reason && (
        <p className="text-sm text-ds-warning-text bg-ds-warning-subtle border-[0.5px] border-ds-border rounded-ds-md p-3 mb-4">
          {reason}
        </p>
      )}
      {knownHosts.length > 0 && (
        <div className="mb-5">
          <p className="mb-2 text-xs font-medium text-ds-text-muted">登録済みのサーバー</p>
          <div className="flex flex-wrap gap-2">
            {knownHosts.map(({ host: knownHost }) => (
              <Chip
                key={knownHost}
                onClick={() => handleCandidate(knownHost)}
                className="h-8 px-3 text-sm"
              >
                {knownHost}
              </Chip>
            ))}
          </div>
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Misskeyサーバー" htmlFor="host">
          <Input
            id="host"
            type="text"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="example.com"
            required
          />
        </Field>
        {error && <p className="text-sm text-ds-danger-text">{error}</p>}
        <Button type="submit" variant="primary" fullWidth disabled={submitting}>
          {submitting ? '接続中...' : isAddAccount ? 'アカウントを追加' : 'Misskeyでログイン'}
        </Button>
        {hasExistingSession && !isAddAccount && (
          <p className="text-xs text-ds-text-muted text-center mt-2">
            別のアカウントを追加する場合は
            <Link to="/login?add=1" className="text-ds-text underline hover:text-ds-accent-text">
              こちら
            </Link>
          </p>
        )}
      </form>
    </>
  );

  const renderSignin = (targetHost: string, expired: boolean) => (
    <div className="space-y-4">
      {expired && (
        <Info tone="warning">
          {targetHost} のセッションの有効期限が切れました。もう一度サインインしてください。
        </Info>
      )}
      <div className="rounded-ds-md border-[0.5px] border-ds-accent bg-ds-accent-subtle-solid p-4 text-center">
        <p className="text-xs text-ds-text-muted">
          {isAddAccount ? '追加するサーバー' : 'サインインするサーバー'}
        </p>
        <p className="mt-1 break-all text-base font-bold text-ds-text">{targetHost}</p>
      </div>
      {!expired && (
        <p className="text-sm text-ds-text text-center">
          このサーバーのMisskeyアカウントでサインインします。
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-ds-danger-text">
          {error}
        </p>
      )}
      <Button
        variant="primary"
        fullWidth
        disabled={submitting}
        onClick={() => void startLogin(targetHost)}
      >
        {submitting ? '接続中...' : isAddAccount ? 'アカウントを追加' : 'Misskeyでログイン'}
      </Button>
      <Button variant="secondary" fullWidth onClick={() => openForm(targetHost)}>
        {isAddAccount ? '別のサーバーを使う' : '別のアカウントを使う'}
      </Button>
    </div>
  );

  const renderAccounts = (targetHost: string) => (
    <div className="space-y-4">
      <Info>{targetHost} に登録済みのアカウントがあります。使うアカウントを選んでください。</Info>
      <div className="space-y-2">
        {accountsForHost(targetHost).map(({ session, index }) => (
          <button
            key={session.userId}
            type="button"
            onClick={() => void handleActivate(index, targetHost)}
            className="flex w-full items-center gap-3 rounded-ds-md border-[0.5px] border-ds-border bg-ds-surface p-3 text-left transition-colors hover:bg-ds-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-focus"
          >
            <Avatar src={session.avatarUrl} name={session.name} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ds-text">
                {session.name}
              </span>
              <span className="block truncate text-xs text-ds-text-muted">
                @{session.username}@{session.host}
              </span>
            </span>
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-ds-danger-text">
          {error}
        </p>
      )}
      <Button variant="secondary" fullWidth onClick={() => openForm(targetHost)}>
        別のアカウントを使う
      </Button>
    </div>
  );

  const renderContent = () => {
    if (screen.kind === 'loading') {
      return (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <Spinner size="lg" />
          <p className="text-sm text-ds-text-muted">アカウントを確認しています...</p>
        </div>
      );
    }
    if (screen.kind === 'signin') {
      return renderSignin(screen.host, screen.expired);
    }
    if (screen.kind === 'accounts') {
      return renderAccounts(screen.host);
    }
    return renderForm();
  };

  return (
    <div className="min-h-dvh bg-ds-bg flex flex-col lg:grid lg:grid-cols-2">
      <div className="hidden lg:flex lg:flex-col items-center justify-center bg-ds-surface border-r-[0.5px] border-ds-border px-8 py-12">
        {brand}
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 lg:py-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-6 flex flex-col items-center">
            <AppLogo className="h-14 w-14 text-ds-text" iconClassName="h-8 w-8" />
            <span className="mt-3 text-xl font-bold text-ds-text truncate max-w-full">
              {appName}
            </span>
          </div>

          <Panel className="p-6 sm:p-8">
            <h1 className="text-xl font-bold text-center mb-1.5 text-ds-text">
              {isAddAccount ? 'アカウントを追加' : 'ログイン'}
            </h1>
            <p className="text-sm text-ds-text-muted text-center mb-6">
              {isAddAccount ? 'アカウントを追加' : 'Misskeyアカウントでログイン'}
            </p>
            {renderContent()}
          </Panel>
        </div>
      </div>
    </div>
  );
}
