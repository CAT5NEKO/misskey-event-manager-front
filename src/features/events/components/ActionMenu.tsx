import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@design-system/index';
import { cn } from '@design-system/lib/cn';

export interface ActionMenuItem {
  key: string;
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  tone?: 'default' | 'danger';
  separatorBefore?: boolean;
}

interface ActionMenuProps {
  label: string;
  icon: ReactNode;
  items: ActionMenuItem[];
  disabled?: boolean;
}

export function ActionMenu({ label, icon, items, disabled = false }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (disabled) {
      setOpen(false);
      return;
    }
    const firstItem = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
    firstItem?.focus();
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        rootRef.current?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, disabled]);

  if (items.length === 0) return null;

  return (
    <div ref={rootRef} className="relative">
      <Button
        variant="secondary"
        size="md"
        className="w-9 min-w-0 px-0"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        {icon}
      </Button>
      {open && !disabled && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          className="absolute right-0 top-full z-50 mt-1 min-w-48 rounded-ds-lg border-[0.5px] border-ds-border bg-ds-surface p-1 shadow-ds"
        >
          {items.map((item, index) => (
            <div key={item.key}>
              {item.separatorBefore && index > 0 && (
                <div className="my-1 border-t-[0.5px] border-ds-border" />
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
                className={cn(
                  'flex w-full items-center gap-2 rounded-ds-md px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-focus',
                  item.tone === 'danger'
                    ? 'text-ds-danger-text hover:bg-ds-danger-subtle'
                    : 'text-ds-text hover:bg-ds-surface-hover',
                )}
              >
                {item.icon}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
