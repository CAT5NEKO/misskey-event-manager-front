import { describe, expect, it } from 'vitest';
import { canonicalInstanceHost, instanceHostsMatch, normalizeInstanceHost } from './instanceHost';

describe('normalizeInstanceHost', () => {
  it('normalizes valid hosts', () => {
    expect(normalizeInstanceHost('Example.COM')).toBe('example.com');
    expect(normalizeInstanceHost('  https://fedi.example/  ')).toBe('fedi.example');
    expect(normalizeInstanceHost('http://localhost:3000')).toBe('localhost:3000');
    expect(normalizeInstanceHost('example.com:443')).toBe('example.com:443');
    expect(normalizeInstanceHost('sub-domain.example.com')).toBe('sub-domain.example.com');
  });

  it('converts internationalized domain names to ASCII', () => {
    expect(normalizeInstanceHost('例え.jp')).toBe('xn--r8jz45g.jp');
  });

  it('rejects malformed or unsafe hosts', () => {
    for (const value of [
      '',
      '   ',
      'example .com',
      'user@example.com',
      'example.com/path',
      'example.com?query=1',
      'example.com#fragment',
      'example.com\\path',
      'example.com.',
      'example..com',
      '-example.com',
      'example-.com',
      'example_com',
      'example.com:0',
      'example.com:65536',
      'example.com:abc',
      'example.com:0443',
      'example.com:443:444',
      '::1',
      '[2001:db8::1]',
      'a'.repeat(254),
      'example.com\n',
      'javascript:alert(1)',
    ]) {
      expect(normalizeInstanceHost(value), value).toBeNull();
    }
  });
});

describe('default port matching', () => {
  it('treats default ports as equivalent only for matching', () => {
    expect(canonicalInstanceHost('example.com:443')).toBe('example.com');
    expect(canonicalInstanceHost('example.com:80')).toBe('example.com');
    expect(canonicalInstanceHost('example.com:8443')).toBe('example.com:8443');
    expect(instanceHostsMatch('example.com:443', 'Example.COM')).toBe(true);
    expect(instanceHostsMatch('example.com:80', 'example.com')).toBe(true);
    expect(instanceHostsMatch('example.com:8443', 'example.com')).toBe(false);
    expect(instanceHostsMatch('example.com', 'other.example')).toBe(false);
    expect(instanceHostsMatch('bad host', 'example.com')).toBe(false);
    expect(instanceHostsMatch('', '')).toBe(false);
  });
});
