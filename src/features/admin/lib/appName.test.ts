import { describe, expect, it } from 'vitest';
import { validateAppName } from './appName';

describe('validateAppName', () => {
  it('accepts a non-empty name and trims it for validation', () => {
    expect(validateAppName('MyApp')).toBe('');
    expect(validateAppName('  My App  ')).toBe('');
  });

  it('rejects empty and whitespace-only names', () => {
    expect(validateAppName('')).toBe('アプリ名を入力してください');
    expect(validateAppName('   ')).toBe('アプリ名を入力してください');
  });

  it('rejects control characters', () => {
    expect(validateAppName('My\nApp')).toBe('アプリ名に制御文字は使用できません');
    expect(validateAppName('My\tApp')).toBe('アプリ名に制御文字は使用できません');
    expect(validateAppName('My\u0000App')).toBe('アプリ名に制御文字は使用できません');
  });

  it('accepts 100 characters and rejects 101 characters', () => {
    expect(validateAppName('あ'.repeat(100))).toBe('');
    expect(validateAppName('あ'.repeat(101))).toBe('アプリ名は100文字以内で入力してください');
    expect(validateAppName('😀'.repeat(100))).toBe('');
    expect(validateAppName('😀'.repeat(101))).toBe('アプリ名は100文字以内で入力してください');
  });

  it('allows special characters', () => {
    expect(validateAppName('<My & "App"> $1')).toBe('');
  });
});
