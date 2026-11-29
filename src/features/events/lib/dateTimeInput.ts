export type DateTimeMode = 'date' | 'datetime-local';

export function digitsNeeded(mode: DateTimeMode): number {
  return mode === 'datetime-local' ? 12 : 8;
}

export function extractDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function formatDateTimeDigits(digits: string, mode: DateTimeMode): string {
  const d = digits;
  let out = d.slice(0, 4);
  if (d.length > 4) out += '/' + d.slice(4, 6);
  if (d.length > 6) out += '/' + d.slice(6, 8);
  if (mode === 'datetime-local') {
    if (d.length > 8) out += ' ' + d.slice(8, 10);
    if (d.length > 10) out += ':' + d.slice(10, 12);
  }
  return out;
}

export function isCompleteDateTime(digits: string, mode: DateTimeMode): boolean {
  if (digits.length !== digitsNeeded(mode)) return false;
  const year = Number(digits.slice(0, 4));
  const month = Number(digits.slice(4, 6));
  const day = Number(digits.slice(6, 8));
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return false;
  }
  if (mode === 'datetime-local') {
    const hour = Number(digits.slice(8, 10));
    const minute = Number(digits.slice(10, 12));
    if (hour > 23 || minute > 59) return false;
  }
  return true;
}

export function toNativeDateTime(digits: string, mode: DateTimeMode): string {
  const date = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  if (mode === 'date') return date;
  return `${date}T${digits.slice(8, 10)}:${digits.slice(10, 12)}`;
}

export function displayFromNative(value: string, mode: DateTimeMode): string {
  if (!value) return '';
  const digits = extractDigits(value);
  if (digits.length < digitsNeeded(mode)) return formatDateTimeDigits(digits, mode);
  return formatDateTimeDigits(digits.slice(0, digitsNeeded(mode)), mode);
}
