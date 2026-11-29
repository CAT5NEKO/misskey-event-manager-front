import { useEffect, useRef, useState } from 'react';
import { IconCalendar } from '@tabler/icons-react';
import { Input } from '@design-system/index';
import { cn } from '@design-system/lib/cn';
import { useMediaQuery } from '@shared/hooks/useMediaQuery';
import {
  digitsNeeded,
  displayFromNative,
  extractDigits,
  formatDateTimeDigits,
  isCompleteDateTime,
  toNativeDateTime,
  type DateTimeMode,
} from '../lib/dateTimeInput';

interface DateTimeFieldProps {
  mode: DateTimeMode;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  min?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}

export function DateTimeField({
  mode,
  value,
  onChange,
  onBlur,
  min,
  id,
  disabled,
  className,
}: DateTimeFieldProps) {
  const coarse = useMediaQuery('(pointer: coarse)');
  const narrow = useMediaQuery('(max-width: 500px)');
  const isMobile = coarse || narrow;

  const [text, setText] = useState(() => displayFromNative(value, mode));
  const textRef = useRef<HTMLInputElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (document.activeElement === textRef.current) return;
    setText(displayFromNative(value, mode));
  }, [value, mode]);

  if (!isMobile) {
    return (
      <Input
        id={id}
        type={mode}
        value={value}
        min={min}
        disabled={disabled}
        className={className}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
      />
    );
  }

  const handleTextChange = (raw: string) => {
    const needed = digitsNeeded(mode);
    const digits = extractDigits(raw).slice(0, needed);
    setText(formatDateTimeDigits(digits, mode));
    if (digits.length === 0) {
      onChange('');
      return;
    }
    if (digits.length !== needed || !isCompleteDateTime(digits, mode)) return;
    const nativeValue = toNativeDateTime(digits, mode);
    if (min && nativeValue < min) return;
    onChange(nativeValue);
  };

  const handleBlur = () => {
    const digits = extractDigits(text);
    if (!isCompleteDateTime(digits, mode)) {
      setText(displayFromNative(value, mode));
    }
    onBlur?.();
  };

  const openPicker = () => {
    const el = nativeRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {}
    }
    el.focus();
  };

  return (
    <div className={cn('relative', className)}>
      <Input
        id={id}
        ref={textRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={mode === 'date' ? 'YYYY/MM/DD' : 'YYYY/MM/DD HH:mm'}
        value={text}
        disabled={disabled}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        className="pr-10"
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="カレンダーを開く"
        disabled={disabled}
        onClick={openPicker}
        className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-ds-md text-ds-text-muted transition-colors hover:bg-ds-surface-hover hover:text-ds-text disabled:cursor-not-allowed disabled:opacity-50"
      >
        <IconCalendar size={18} aria-hidden="true" />
      </button>
      <input
        ref={nativeRef}
        type={mode}
        value={value}
        min={min}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          onChange(e.target.value);
          setText(displayFromNative(e.target.value, mode));
        }}
        className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0"
      />
    </div>
  );
}
