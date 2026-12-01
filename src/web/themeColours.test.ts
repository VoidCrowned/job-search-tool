// Checks the colour tokens in styles.css: dark uses the "void_dark" terminal scheme, and every text colour
// stays readable (WCAG AA, 4.5:1) on the backgrounds it is used on, in both themes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2].toLowerCase()]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const light = tokens(':root');
const dark = tokens(":root[data-theme='dark']");

/** [text, background] pairs as the stylesheet uses them. */
const PAIRS = [
  ['text', 'bg'], ['text', 'surface'], ['strong', 'surface'], ['muted', 'bg'], ['muted', 'surface'],
  ['link', 'surface'], ['link', 'bg'], ['error', 'surface'], ['accent', 'surface'], ['success', 'surface'],
  ['on-accent', 'accent'], ['on-primary', 'primary'], ['on-primary-hover', 'primary-hover'], ['on-error', 'error'],
  ['badge-text', 'badge'], ['muted', 'surface-inset'], ['strong', 'badge'],
] as const;

describe('theme colours', () => {
  it('dark uses the void_dark terminal colours', () => {
    expect(dark).toMatchObject({ bg: '#0a0514', surface: '#0f081f', text: '#bbb1fe', strong: '#e4e4ff', border: '#3b2c66', accent: '#8372fd', primary: '#6235ff', link: '#6ccbff', error: '#ff3e85', success: '#53b800', focus: '#8dfffa' });
  });

  it('the media-query dark block matches the explicit dark theme', () => {
    const start = css.indexOf("@media (prefers-color-scheme: dark) {\n  :root:not([data-theme='light'])");
    const block = css.slice(start, css.indexOf('}', start));
    const media = Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2].toLowerCase()]));
    expect(media).toEqual(dark);
  });

  for (const [name, theme] of [['light', light], ['dark', dark]] as const) {
    it(`${name}: every text colour is readable on its background`, () => {
      const low = PAIRS.map(([fg, bg]) => ({ pair: `${fg} on ${bg}`, ratio: Math.round(contrast(theme[fg], theme[bg]) * 100) / 100 })).filter((p) => p.ratio < 4.5);
      expect(low).toEqual([]);
    });
  }
});
