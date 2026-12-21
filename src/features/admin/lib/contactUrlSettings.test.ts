import { describe, expect, it } from 'vitest';
import {
  CONTACT_URL_SETTING_KEYS,
  isContactUrlSettingKey,
  normalizeAllowedHostInput,
  parseStoredAllowedHosts,
} from './contactUrlSettings';

describe('isContactUrlSettingKey', () => {
  it('identifies only the contact URL settings keys', () => {
    expect(isContactUrlSettingKey(CONTACT_URL_SETTING_KEYS.RESTRICT)).toBe(true);
    expect(isContactUrlSettingKey(CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS)).toBe(true);
    expect(isContactUrlSettingKey('app.name')).toBe(false);
  });
});

describe('normalizeAllowedHostInput', () => {
  it('normalizes exact hosts and wildcard hosts', () => {
    expect(normalizeAllowedHostInput(' Discord.GG. ')).toEqual({ ok: true, value: 'discord.gg' });
    expect(normalizeAllowedHostInput('*.Example.COM')).toEqual({
      ok: true,
      value: '*.example.com',
    });
    expect(normalizeAllowedHostInput('chat.sub.example.com')).toEqual({
      ok: true,
      value: 'chat.sub.example.com',
    });
  });

  it('rejects empty, URL-shaped, wildcard and local inputs', () => {
    const invalid = [
      '',
      '   ',
      'https://discord.gg',
      'discord.gg/path',
      'discord.gg:443',
      'user@discord.gg',
      'localhost',
      'app.localhost',
      'printer.local',
      'service.internal',
      '127.0.0.1',
      '8.8.8.8',
      '*.com',
      '*',
      '*.*.example.com',
      'bad_host.example',
      'exa mple.com',
      '例え.テスト',
    ];
    for (const input of invalid) {
      expect(normalizeAllowedHostInput(input).ok, input).toBe(false);
    }
  });
});

describe('parseStoredAllowedHosts', () => {
  it('parses arrays and JSON strings while filtering invalid entries', () => {
    expect(parseStoredAllowedHosts(['discord.gg', ' *.example.com ', ''])).toEqual([
      'discord.gg',
      '*.example.com',
    ]);
    expect(parseStoredAllowedHosts('["discord.gg", 1, " slack.com "]')).toEqual([
      'discord.gg',
      'slack.com',
    ]);
  });

  it('returns empty array for malformed or non-list values', () => {
    expect(parseStoredAllowedHosts(null)).toEqual([]);
    expect(parseStoredAllowedHosts('not json')).toEqual([]);
    expect(parseStoredAllowedHosts({})).toEqual([]);
  });
});
