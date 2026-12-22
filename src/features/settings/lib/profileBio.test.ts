import { describe, expect, it } from 'vitest';
import { PROFILE_BIO_MAX_LENGTH, countProfileBioChars } from './profileBio';

describe('countProfileBioChars', () => {
  it('counts code points for Japanese text and emoji', () => {
    expect(countProfileBioChars('')).toBe(0);
    expect(countProfileBioChars('あいうえお')).toBe(5);
    expect(countProfileBioChars('😀')).toBe(1);
    expect(countProfileBioChars('👨‍👩‍👧‍👦')).toBe(7);
  });

  it('compares the 200 character boundary by code point', () => {
    expect(countProfileBioChars('あ'.repeat(PROFILE_BIO_MAX_LENGTH))).toBe(
      PROFILE_BIO_MAX_LENGTH,
    );
    expect(countProfileBioChars('😀'.repeat(PROFILE_BIO_MAX_LENGTH))).toBe(
      PROFILE_BIO_MAX_LENGTH,
    );
    expect(countProfileBioChars('あ'.repeat(PROFILE_BIO_MAX_LENGTH + 1))).toBe(
      PROFILE_BIO_MAX_LENGTH + 1,
    );
  });
});
