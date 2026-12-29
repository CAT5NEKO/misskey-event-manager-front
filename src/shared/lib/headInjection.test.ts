import { describe, expect, it } from 'vitest';
import { injectHead } from './headInjection';

describe('injectHead', () => {
  it('replaces managed head tags and inserts the fragment before </head>', () => {
    const html = `<!doctype html><html><head><title>old</title><meta property="og:title" content="old"><meta name="theme-color" content="#000"><link rel="stylesheet" href="/assets/app.css"><link rel="icon" href="/old.ico"></head><body></body></html>`;
    const fragment = '<title>new</title><link rel="stylesheet" href="/branding/theme.css?v=1">';
    const result = injectHead(html, fragment);
    expect(result).not.toContain('<title>old</title>');
    expect(result).not.toContain('og:title');
    expect(result).not.toContain('name="theme-color"');
    expect(result).not.toContain('/old.ico');
    expect(result).toContain('<link rel="stylesheet" href="/assets/app.css">');
    expect(result).toContain(fragment);
    expect(result.indexOf(fragment)).toBeLessThan(result.indexOf('</head>'));
  });

  it('handles uppercase head tags', () => {
    const result = injectHead('<html><HEAD></HEAD><body></body></html>', '<title>x</title>');
    expect(result).toContain('<title>x</title>');
    expect(result.toLowerCase()).toContain('</head>');
  });

  it('prepends the fragment when there is no head closing tag', () => {
    const result = injectHead('<div>body</div>', '<title>x</title>');
    expect(result.startsWith('<title>x</title>')).toBe(true);
  });
});
