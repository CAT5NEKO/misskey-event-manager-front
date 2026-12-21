import { describe, expect, it } from 'vitest';
import { sanitizeInternalRedirect } from './redirect';

describe('sanitizeInternalRedirect', () => {
  it('accepts internal paths', () => {
    expect(sanitizeInternalRedirect('/events/abc')).toBe('/events/abc');
    expect(sanitizeInternalRedirect('/events/abc?x=1')).toBe('/events/abc?x=1');
  });

  it('rejects external and malformed redirects', () => {
    expect(sanitizeInternalRedirect('https://evil.example/')).toBeNull();
    expect(sanitizeInternalRedirect('//evil.example/')).toBeNull();
    expect(sanitizeInternalRedirect('/\\evil.example/')).toBeNull();
    expect(sanitizeInternalRedirect('/%2f%2fevil.example/')).toBeNull();
    expect(sanitizeInternalRedirect('/%5cevil.example/')).toBeNull();
    expect(sanitizeInternalRedirect('/events/%0d%0aLocation:evil')).toBeNull();
    expect(sanitizeInternalRedirect('javascript:alert(1)')).toBeNull();
    expect(sanitizeInternalRedirect('')).toBeNull();
    expect(sanitizeInternalRedirect(null)).toBeNull();
    expect(sanitizeInternalRedirect(undefined)).toBeNull();
  });
});
