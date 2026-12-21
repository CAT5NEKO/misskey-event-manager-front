import { describe, expect, it } from 'vitest';
import { containsHttpUrl, externalHost, mapsSearchUrl, toExternalUrl } from './links';

describe('toExternalUrl', () => {
  it('accepts plain http(s) urls and preserves them', () => {
    expect(toExternalUrl('https://zoom.us/j/123')).toBe('https://zoom.us/j/123');
    expect(toExternalUrl('http://example.com/a?b=1')).toBe('http://example.com/a?b=1');
  });

  it('normalizes scheme case and trims surrounding whitespace', () => {
    expect(toExternalUrl('  HTTPS://Example.com/Path  ')).toBe('https://example.com/Path');
  });

  it('rejects non-http schemes (script/data/ftp)', () => {
    expect(toExternalUrl('javascript:alert(1)')).toBeNull();
    expect(toExternalUrl('data:text/html,<b>x</b>')).toBeNull();
    expect(toExternalUrl('ftp://example.com')).toBeNull();
    expect(toExternalUrl('file:///etc/passwd')).toBeNull();
  });

  it('rejects schemeless hosts and malformed urls', () => {
    expect(toExternalUrl('www.example.com')).toBeNull();
    expect(toExternalUrl('example.com/path')).toBeNull();
    expect(toExternalUrl('http://')).toBeNull();
    expect(toExternalUrl('')).toBeNull();
  });
});

describe('externalHost', () => {
  it('returns normalized host for allowed urls', () => {
    expect(externalHost('https://Discord.GG/invite')).toBe('discord.gg');
    expect(externalHost('  https://chat.example.com:443/room  ')).toBe('chat.example.com');
  });

  it('returns null for invalid or non-http urls', () => {
    expect(externalHost('javascript:alert(1)')).toBeNull();
    expect(externalHost('example.com')).toBeNull();
    expect(externalHost('')).toBeNull();
  });
});

describe('mapsSearchUrl', () => {
  it('builds an encoded Google Maps search query and trims input', () => {
    expect(mapsSearchUrl('  東京駅  ')).toBe(
      'https://www.google.com/maps/search/?api=1&query=%E6%9D%B1%E4%BA%AC%E9%A7%85',
    );
    expect(mapsSearchUrl('a b&c')).toBe(
      'https://www.google.com/maps/search/?api=1&query=a%20b%26c',
    );
  });
});

describe('containsHttpUrl', () => {
  it('detects embedded urls', () => {
    expect(containsHttpUrl('会場 https://maps.apple.com/x 最寄り')).toBe(true);
    expect(containsHttpUrl('HTTPS://X.TEST')).toBe(true);
  });

  it('is false for plain text and non-http schemes', () => {
    expect(containsHttpUrl('オンライン')).toBe(false);
    expect(containsHttpUrl('javascript:alert(1)')).toBe(false);
    expect(containsHttpUrl('')).toBe(false);
  });
});
