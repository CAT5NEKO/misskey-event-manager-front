import { Button } from '@design-system/index';
import { formatCandidateDateLong } from '../lib/schedule';

interface FinalizeDialogProps {
  dates: string[];
  busy: boolean;
  onClose: () => void;
  onConfirm: (date: string) => void;
}

export function FinalizeDialog({ dates, busy, onClose, onConfirm }: FinalizeDialogProps) {
  return (
    <div
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ds-overlay p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm rounded-ds-lg bg-ds-surface p-5 shadow-ds"
      >
        <h2 className="text-base font-bold text-ds-text">日程を確定</h2>
        <p className="mt-2 text-sm text-ds-text-muted">
          開催日として確定する日程を選択してください。確定後は取り消せません。
        </p>
        <div className="mt-4 space-y-2">
          {dates.map((d) => (
            <button
              key={d}
              type="button"
              disabled={busy}
              onClick={() => onConfirm(d)}
              className="flex w-full items-center justify-between rounded-ds-md border-[0.5px] border-ds-border bg-ds-surface px-3 py-2.5 text-sm font-medium text-ds-text transition-colors hover:bg-ds-surface-hover disabled:opacity-50"
            >
              <span>{formatCandidateDateLong(d)}</span>
            </button>
          ))}
        </div>
        <div className="mt-5 flex justify-end">
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            キャンセル
          </Button>
        </div>
      </div>
    </div>
  );
}
