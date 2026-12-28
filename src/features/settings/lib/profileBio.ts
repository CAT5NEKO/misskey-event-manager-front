export const PROFILE_BIO_MAX_LENGTH = 1500;

export function countProfileBioChars(value: string): number {
  return [...value].length;
}
