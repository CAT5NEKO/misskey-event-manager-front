import { useEffect, useRef } from 'react';
import { Button } from '@design-system/index';
import { formatCandidateDateLong } from '../lib/schedule';

interface FinalizeDialogProps {
  dates: string[];
  busy: boolean;
  onClose: () => void;
  onConfirm: (date: string) => void;
}

export function FinalizeDialog({ dates, busy, onClose, onConfirm }: FinalizeDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    dialogRef.current?.focus();
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  return (
    <div
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ds-overlay p-4"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="finalize-dialog-title"
        tabIndex={-1}
        className="w-full max-w-sm rounded-ds-lg bg-ds-surface p-5 shadow-ds focus:outline-none"
      >
        <h2 id="finalize-dialog-title" className="text-base font-bold text-ds-text">
          日程を確定
        </h2>
        <p className="mt-2 text-sm text-ds-text-muted">
          開催日として確定する日程を選択してください。確定後は取り消せません。
        </p>
        {dates.length === 0 ? (
          <p className="mt-4 text-sm text-ds-text-muted">確定できる日程がありません。</p>
        ) : (
          <div className="mt-4 max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {dates.map((d) => (
              <button
                key={d}
                type="button"
                disabled={busy}
                onClick={() => onConfirm(d)}
                className="flex w-full items-center justify-between rounded-ds-md border-[0.5px] border-ds-border bg-ds-surface px-3 py-2.5 text-sm font-medium text-ds-text transition-colors hover:bg-ds-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-focus disabled:opacity-50"
              >
                <span>{formatCandidateDateLong(d)}</span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-5 flex justify-end">
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            キャンセル
          </Button>
        </div>
      </div>
    </div>
  );
}
