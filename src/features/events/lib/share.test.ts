import { describe, expect, it } from 'vitest';
import { buildMisskeyShareUrl, buildShareUrl } from './share';

describe('buildShareUrl', () => {
  it('removes existing hints and sets the sharer host', () => {
    const result = new URL(
      buildShareUrl(
        'https://calendar.example/events/abc?from=old.example&via=other.example&tab=1#top',
        'Sharer.Example',
      ),
    );
    expect(result.origin).toBe('https://calendar.example');
    expect(result.pathname).toBe('/events/abc');
    expect(result.searchParams.get('from')).toBeNull();
    expect(result.searchParams.get('via')).toBe('sharer.example');
    expect(result.searchParams.get('tab')).toBe('1');
    expect(result.hash).toBe('#top');
  });

  it('removes hints when the viewer is not logged in or the host is invalid', () => {
    const anonymous = new URL(
      buildShareUrl('https://calendar.example/events/abc?from=old.example', null),
    );
    expect(anonymous.searchParams.has('from')).toBe(false);
    expect(anonymous.searchParams.has('via')).toBe(false);

    const invalid = new URL(
      buildShareUrl(
        'https://calendar.example/events/abc?from=old.example&via=other.example',
        'bad host/path',
      ),
    );
    expect(invalid.searchParams.has('from')).toBe(false);
    expect(invalid.searchParams.has('via')).toBe(false);
  });
});

describe('buildMisskeyShareUrl', () => {
  it('builds an encoded share URL on the user instance', () => {
    const result = new URL(
      buildMisskeyShareUrl(
        'Fedi.Example',
        '予定 & 相談',
        'https://calendar.example/events/abc?via=fedi.example',
      ) ?? '',
    );
    expect(result.origin).toBe('https://fedi.example');
    expect(result.pathname).toBe('/share');
    expect(result.searchParams.get('text')).toBe('予定 & 相談');
    expect(result.searchParams.get('url')).toBe(
      'https://calendar.example/events/abc?via=fedi.example',
    );
  });

  it('uses http for local development hosts and rejects invalid hosts', () => {
    expect(
      buildMisskeyShareUrl('localhost:3000', 'title', 'https://calendar.example/events/1'),
    ).toBe(
      'http://localhost:3000/share?text=title&url=https%3A%2F%2Fcalendar.example%2Fevents%2F1',
    );
    expect(
      buildMisskeyShareUrl('bad host/path', 'title', 'https://calendar.example/events/1'),
    ).toBeNull();
    expect(buildMisskeyShareUrl('', 'title', 'https://calendar.example/events/1')).toBeNull();
  });
});
