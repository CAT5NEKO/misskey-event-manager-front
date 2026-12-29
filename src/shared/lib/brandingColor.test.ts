import { describe, expect, it } from 'vitest';
import {
  LOW_CONTRAST_THRESHOLD,
  accentContrastWithSurface,
  deriveTheme,
  hasLowSurfaceContrast,
  isValidAccentColor,
  normalizeAccentColor,
} from './brandingColor';

function exactContrastWithWhite(hex: string): number {
  const toChannel = (start: number) => {
    const c = parseInt(hex.slice(start, start + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * toChannel(1) + 0.7152 * toChannel(3) + 0.0722 * toChannel(5);
  return 1.05 / (lum + 0.05);
}

describe('brandingColor', () => {
  it('keeps the default palette unchanged', () => {
    expect(deriveTheme('#86b300')).toEqual({
      accent: '#86b300',
      hover: '#789f00',
      subtle: 'rgba(134, 179, 0, 0.15)',
      subtleSolid: '#edf4d9',
      onAccent: '#ffffff',
      focus: 'rgba(134, 179, 0, 0.3)',
      accentText: '#86b300',
      accentBorder: 'transparent',
    });
  });

  it('normalizes and validates hex colors', () => {
    expect(normalizeAccentColor(' #AABBCC ')).toBe('#aabbcc');
    expect(isValidAccentColor('#123456')).toBe(true);
    expect(isValidAccentColor('#fff')).toBe(false);
    expect(isValidAccentColor('red')).toBe(false);
    expect(isValidAccentColor('#12345g')).toBe(false);
    expect(deriveTheme('invalid').accent).toBe('#86b300');
  });

  it('chooses dark text and a border for very light accents', () => {
    const tokens = deriveTheme('#ffffff');
    expect(tokens.onAccent).toBe('#000000');
    expect(tokens.accentBorder).not.toBe('transparent');
    expect(accentContrastWithSurface('#ffffff')).toBeCloseTo(1, 5);
    expect(hasLowSurfaceContrast('#ffffff')).toBe(true);
    expect(hasLowSurfaceContrast('#86b300')).toBe(false);
  });

  it('does not flag dark or mid monochrome accents as low contrast', () => {
    expect(LOW_CONTRAST_THRESHOLD).toBe(2.3);
    for (const color of ['#000000', '#333333', '#808080', '#949494', '#86b300']) {
      expect(hasLowSurfaceContrast(color)).toBe(false);
    }
    expect(hasLowSurfaceContrast('#b0b0b0')).toBe(true);
    expect(deriveTheme('#000000').onAccent).toBe('#ffffff');
  });

  it('lightens hover for near-black and darkens hover for normal colors', () => {
    const black = deriveTheme('#050505');
    expect(black.hover).not.toBe(black.accent);
    const channels = [
      black.hover.slice(1, 3),
      black.hover.slice(3, 5),
      black.hover.slice(5, 7),
    ].map((v) => parseInt(v, 16));
    expect(channels[0] + channels[1] + channels[2]).toBeGreaterThan(15);
    const blue = deriveTheme('#3366cc');
    expect(parseInt(blue.hover.slice(1, 3), 16)).toBeLessThan(0x33);
  });

  it('derives readable accent text for bright colors', () => {
    for (const color of ['#ffff00', '#00ff00', '#ff0000', '#cccccc', '#777777', '#0000ff']) {
      const tokens = deriveTheme(color);
      expect(exactContrastWithWhite(tokens.accentText)).toBeGreaterThanOrEqual(4.49);
    }
  });

  it('keeps accent text readable on the subtle solid background', () => {
    for (const color of ['#3366cc', '#ffff00']) {
      const tokens = deriveTheme(color);
      const text = tokens.accentText;
      const bg = tokens.subtleSolid;
      const lum = (hex: string) => {
        const channel = (start: number) => {
          const c = parseInt(hex.slice(start, start + 2), 16) / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
      };
      const ratio = (lum(bg) + 0.05) / (lum(text) + 0.05);
      expect(ratio).toBeGreaterThanOrEqual(4.49);
    }
  });
});
