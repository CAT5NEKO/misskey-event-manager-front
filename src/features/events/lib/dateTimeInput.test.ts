import { describe, expect, it } from 'vitest';
import {
  digitsNeeded,
  displayFromNative,
  extractDigits,
  formatDateTimeDigits,
  isCompleteDateTime,
  toNativeDateTime,
} from './dateTimeInput';

describe('dateTimeInput', () => {
  it('reports digit length per mode', () => {
    expect(digitsNeeded('date')).toBe(8);
    expect(digitsNeeded('datetime-local')).toBe(12);
  });

  it('strips non-digits', () => {
    expect(extractDigits('2026/12/01 18:30')).toBe('202612011830');
    expect(extractDigits('2026-12-01T18:30')).toBe('202612011830');
    expect(extractDigits('abc')).toBe('');
  });

  it('formats pairs progressively', () => {
    expect(formatDateTimeDigits('', 'date')).toBe('');
    expect(formatDateTimeDigits('2026', 'date')).toBe('2026');
    expect(formatDateTimeDigits('20261', 'date')).toBe('2026/1');
    expect(formatDateTimeDigits('202612', 'date')).toBe('2026/12');
    expect(formatDateTimeDigits('2026120', 'date')).toBe('2026/12/0');
    expect(formatDateTimeDigits('20261201', 'date')).toBe('2026/12/01');
    expect(formatDateTimeDigits('202612011830', 'datetime-local')).toBe('2026/12/01 18:30');
    expect(formatDateTimeDigits('2026120118', 'datetime-local')).toBe('2026/12/01 18');
    expect(formatDateTimeDigits('20261201183', 'datetime-local')).toBe('2026/12/01 18:3');
  });

  it('validates complete values', () => {
    expect(isCompleteDateTime('20261201', 'date')).toBe(true);
    expect(isCompleteDateTime('20261201', 'datetime-local')).toBe(false);
    expect(isCompleteDateTime('202612011830', 'datetime-local')).toBe(true);
    expect(isCompleteDateTime('20261301', 'date')).toBe(false);
    expect(isCompleteDateTime('20261232', 'date')).toBe(false);
    expect(isCompleteDateTime('20260230', 'date')).toBe(false);
    expect(isCompleteDateTime('202612011860', 'datetime-local')).toBe(false);
    expect(isCompleteDateTime('202612011831', 'datetime-local')).toBe(true);
  });

  it('converts to native values', () => {
    expect(toNativeDateTime('20261201', 'date')).toBe('2026-12-01');
    expect(toNativeDateTime('202612011830', 'datetime-local')).toBe('2026-12-01T18:30');
  });

  it('formats native values for display', () => {
    expect(displayFromNative('', 'date')).toBe('');
    expect(displayFromNative('2026-12-01', 'date')).toBe('2026/12/01');
    expect(displayFromNative('2026-12-01T18:30', 'datetime-local')).toBe('2026/12/01 18:30');
  });
});
