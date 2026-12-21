import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@design-system/index';

interface LoginPromptDialogProps {
  open: boolean;
  onClose: () => void;
}

export function LoginPromptDialog({ open, onClose }: LoginPromptDialogProps) {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const redirect = encodeURIComponent(location.pathname + location.search);

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ds-overlay p-0 min-[501px]:items-center min-[501px]:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-prompt-title"
        className="w-full max-w-full rounded-t-ds-lg border-[0.5px] border-ds-border bg-ds-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-ds min-[501px]:max-w-[360px] min-[501px]:rounded-ds-lg min-[501px]:pb-5"
      >
        <h2 id="login-prompt-title" className="text-base font-bold text-ds-text">
          ログインが必要です
        </h2>
        <p className="mt-2 text-sm text-ds-text">
          参加やコメントをするには、お持ちのMisskeyアカウントでログインしてください。
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button
            variant="primary"
            fullWidth
            autoFocus
            onClick={() => {
              onClose();
              navigate(`/login?redirect=${redirect}`);
            }}
          >
            Misskeyでログイン
          </Button>
          <Button variant="ghost" fullWidth onClick={onClose}>
            閉じる
          </Button>
        </div>
      </div>
    </div>
  );
}
