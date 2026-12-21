import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@features/auth/hooks/useAuth';
import { STORAGE_KEYS } from '@shared/storage';
import { Button, Spinner } from '@design-system/index';
import { MIAUTH_REDIRECT_KEY, sanitizeInternalRedirect } from '../lib/redirect';

export function CallbackPage() {
  const [searchParams] = useSearchParams();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const { handleCallback, handleAddAccountCallback } = useAuth();
  const navigate = useNavigate();
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    const session = searchParams.get('session');
    const storedSession = localStorage.getItem(STORAGE_KEYS.MIAUTH_SESSION) || '';
    const csrfToken = localStorage.getItem(STORAGE_KEYS.MIAUTH_CSRF) || '';
    const isAdd = localStorage.getItem(STORAGE_KEYS.MIAUTH_IS_ADD) === '1';
    const redirect = sanitizeInternalRedirect(localStorage.getItem(MIAUTH_REDIRECT_KEY));

    const clearPending = () => {
      localStorage.removeItem(STORAGE_KEYS.MIAUTH_SESSION);
      localStorage.removeItem(STORAGE_KEYS.MIAUTH_CSRF);
      localStorage.removeItem(STORAGE_KEYS.MIAUTH_IS_ADD);
      localStorage.removeItem(MIAUTH_REDIRECT_KEY);
    };

    if (!session || !storedSession || storedSession !== session) {
      clearPending();
      setError('認証セッションが一致しません。もう一度ログインしてください。');
      setLoading(false);
      return;
    }
    if (!csrfToken) {
      clearPending();
      setError('認証情報が見つかりません');
      setLoading(false);
      return;
    }

    const cb = isAdd ? handleAddAccountCallback : handleCallback;

    cb(session, csrfToken)
      .then(() => {
        clearPending();
        navigate(isAdd ? '/settings' : (redirect ?? '/'));
      })
      .catch((err) => {
        clearPending();
        setError(err.message || '認証に失敗しました');
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-ds-bg">
        <div className="text-center">
          <Spinner size="lg" className="mx-auto mb-4" />
          <p className="text-ds-text-muted text-sm">認証中...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-ds-bg p-4">
        <div className="text-center">
          <p className="text-ds-danger-text mb-4 text-sm">{error}</p>
          <Button variant="secondary" size="sm" onClick={() => navigate('/login')}>
            ログインに戻る
          </Button>
        </div>
      </div>
    );
  }

  return null;
}
