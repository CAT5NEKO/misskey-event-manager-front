export const DEFAULT_ACCENT_COLOR = '#86b300';
export const LOW_CONTRAST_THRESHOLD = 2.4;

export interface ThemeTokens {
  accent: string;
  hover: string;
  subtle: string;
  subtleSolid: string;
  onAccent: string;
  focus: string;
  accentText: string;
  accentBorder: string;
}

const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function normalizeAccentColor(value: string): string | null {
  const trimmed = value.trim();
  if (!HEX_PATTERN.test(trimmed)) return null;
  return trimmed.toLowerCase();
}

export function isValidAccentColor(value: string): boolean {
  return normalizeAccentColor(value) !== null;
}

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function parseHex(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function formatHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => {
    const clamped = Math.max(0, Math.min(255, Math.round(v)));
    return clamped.toString(16).padStart(2, '0');
  };
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rf) {
    h = (gf - bf) / d;
    if (gf < bf) h += 6;
  } else if (max === gf) {
    h = (bf - rf) / d + 2;
  } else {
    h = (rf - gf) / d + 4;
  }
  h /= 6;
  return [h, s, l];
}

function hueToChannel(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const r = hueToChannel(p, q, h + 1 / 3);
  const g = hueToChannel(p, q, h);
  const b = hueToChannel(p, q, h - 1 / 3);
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function channelLuminance(v: number): number {
  const c = v / 255;
  if (c <= 0.04045) return c / 12.92;
  return Math.pow((c + 0.055) / 1.055, 2.4);
}

function relativeLuminance(r: number, g: number, b: number): number {
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

function contrastWithWhite(r: number, g: number, b: number): number {
  return 1.05 / (relativeLuminance(r, g, b) + 0.05);
}

function contrastWithLuminance(
  r: number,
  g: number,
  b: number,
  backgroundLuminance: number,
): number {
  return (backgroundLuminance + 0.05) / (relativeLuminance(r, g, b) + 0.05);
}

export function accentContrastWithSurface(accent: string): number {
  const normalized = normalizeAccentColor(accent) ?? DEFAULT_ACCENT_COLOR;
  const [r, g, b] = parseHex(normalized);
  return contrastWithWhite(r, g, b);
}

export function hasLowSurfaceContrast(accent: string): boolean {
  return accentContrastWithSurface(accent) < LOW_CONTRAST_THRESHOLD;
}

export function deriveTheme(accent: string): ThemeTokens {
  const normalized = normalizeAccentColor(accent) ?? DEFAULT_ACCENT_COLOR;
  if (normalized === DEFAULT_ACCENT_COLOR) {
    return {
      accent: DEFAULT_ACCENT_COLOR,
      hover: '#789f00',
      subtle: 'rgba(134, 179, 0, 0.15)',
      subtleSolid: '#edf4d9',
      onAccent: '#ffffff',
      focus: 'rgba(134, 179, 0, 0.3)',
      accentText: deriveAccentText(134, 179, 0, 237, 244, 217),
      accentBorder: 'transparent',
    };
  }
  const [r, g, b] = parseHex(normalized);
  const [h, s, l] = rgbToHsl(r, g, b);

  const hoverL = clamp01(l <= 0.12 ? l + 0.1 : l - 0.08);
  const [hr, hg, hb] = hslToRgb(h, s, hoverL);

  const solidR = Math.round(r * 0.15 + 255 * 0.85);
  const solidG = Math.round(g * 0.15 + 255 * 0.85);
  const solidB = Math.round(b * 0.15 + 255 * 0.85);

  const lum = relativeLuminance(r, g, b);
  const blackContrast = (lum + 0.05) / 0.05;
  const whiteContrast = 1.05 / (lum + 0.05);
  const onAccent = blackContrast >= whiteContrast ? '#000000' : '#ffffff';

  let focusR = r;
  let focusG = g;
  let focusB = b;
  let focusL = l;
  while (contrastWithWhite(focusR, focusG, focusB) < 3.0 && focusL > 0) {
    focusL = clamp01(focusL - 0.02);
    [focusR, focusG, focusB] = hslToRgb(h, s, focusL);
  }

  const accentBorder =
    contrastWithWhite(r, g, b) < LOW_CONTRAST_THRESHOLD ? 'rgba(0, 0, 0, 0.25)' : 'transparent';

  return {
    accent: normalized,
    hover: formatHex(hr, hg, hb),
    subtle: `rgba(${r}, ${g}, ${b}, 0.15)`,
    subtleSolid: formatHex(solidR, solidG, solidB),
    onAccent,
    focus: `rgba(${focusR}, ${focusG}, ${focusB}, 0.3)`,
    accentText: deriveAccentText(r, g, b, solidR, solidG, solidB),
    accentBorder,
  };
}

function deriveAccentText(
  r: number,
  g: number,
  b: number,
  solidR: number,
  solidG: number,
  solidB: number,
): string {
  const [h, s, l] = rgbToHsl(r, g, b);
  const solidLum = relativeLuminance(solidR, solidG, solidB);
  let textR = r;
  let textG = g;
  let textB = b;
  let textL = l;
  while (
    (contrastWithWhite(textR, textG, textB) < 4.5 ||
      contrastWithLuminance(textR, textG, textB, solidLum) < 4.5) &&
    textL > 0
  ) {
    textL = clamp01(textL - 0.02);
    [textR, textG, textB] = hslToRgb(h, s, textL);
  }
  return formatHex(textR, textG, textB);
}

export function themeTokenEntries(tokens: ThemeTokens): [string, string][] {
  return [
    ['--ds-color-accent', tokens.accent],
    ['--ds-color-accent-hover', tokens.hover],
    ['--ds-color-accent-subtle', tokens.subtle],
    ['--ds-color-accent-subtle-solid', tokens.subtleSolid],
    ['--ds-color-on-accent', tokens.onAccent],
    ['--ds-color-focus', tokens.focus],
    ['--ds-color-accent-text', tokens.accentText],
    ['--ds-color-accent-border', tokens.accentBorder],
  ];
}

export function applyThemeToDocument(tokens: ThemeTokens): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const [name, value] of themeTokenEntries(tokens)) {
    root.style.setProperty(name, value);
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', tokens.accent);
  }
}

export function clearThemeFromDocument(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const [name] of themeTokenEntries(deriveTheme(DEFAULT_ACCENT_COLOR))) {
    root.style.removeProperty(name);
  }
}
