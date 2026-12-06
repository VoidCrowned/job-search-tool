// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App.tsx';
import { fakeApi } from './testing/fakeApi.ts';
import { applyReading, DEFAULT_READING, parseReading, READING_KEY, readReading } from './reading.tsx';

const root = document.documentElement;
const attrs = () => ({ size: root.dataset.textSize, spacing: root.dataset.spacing, font: root.dataset.font });
const stored = () => JSON.parse(localStorage.getItem(READING_KEY) ?? 'null') as unknown;
const openPanel = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Reading settings' }));
  return within(screen.getByRole('group', { name: 'Reading settings' }));
};

function clearAttrs() {
  delete root.dataset.textSize;
  delete root.dataset.spacing;
  delete root.dataset.font;
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  fakeApi();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  clearAttrs();
});

describe('reading settings: values', () => {
  it('parses stored values and falls back to the defaults for anything unknown', () => {
    expect(parseReading({ size: 130, spacing: 'wide', font: 'opendyslexic' })).toEqual({ size: 130, spacing: 'wide', font: 'opendyslexic' });
    expect(parseReading({ size: 999, spacing: 'huge', font: 'comic' })).toEqual(DEFAULT_READING);
    expect(parseReading(null)).toEqual(DEFAULT_READING);
    expect(parseReading('x')).toEqual(DEFAULT_READING);
    localStorage.setItem(READING_KEY, '{broken');
    expect(readReading()).toEqual(DEFAULT_READING);
  });

  it('sets the attributes on <html> and saves; the defaults leave no attributes and nothing stored', () => {
    applyReading({ size: 150, spacing: 'wide', font: 'atkinson' });
    expect(attrs()).toEqual({ size: '150', spacing: 'wide', font: 'atkinson' });
    expect(stored()).toEqual({ size: 150, spacing: 'wide', font: 'atkinson' });
    applyReading(DEFAULT_READING);
    expect(attrs()).toEqual({ size: undefined, spacing: undefined, font: undefined });
    expect(localStorage.getItem(READING_KEY)).toBeNull();
  });

  it('theme-init.js applies saved reading settings before React starts, and ignores broken ones', () => {
    const script = readFileSync('public/theme-init.js', 'utf8');
    localStorage.setItem(READING_KEY, JSON.stringify({ size: 130, spacing: 'wide', font: 'opendyslexic' }));
    new Function(script)();
    expect(attrs()).toEqual({ size: '130', spacing: 'wide', font: 'opendyslexic' });
    clearAttrs();
    localStorage.setItem(READING_KEY, JSON.stringify({ size: 999, spacing: 'x', font: '<script>' }));
    new Function(script)();
    expect(attrs()).toEqual({ size: undefined, spacing: undefined, font: undefined });
    localStorage.setItem(READING_KEY, '{broken');
    expect(() => new Function(script)()).not.toThrow();
  });

  it('the stylesheet has a rule for every value', () => {
    const css = readFileSync('src/web/styles.css', 'utf8');
    for (const size of [115, 130, 150]) expect(css).toContain(`:root[data-text-size='${size}'] { font-size: ${size}%; }`);
    expect(css).toContain(":root[data-spacing='wide']");
    expect(css).toMatch(/:root\[data-font='atkinson'\] \{ font-family: 'Atkinson Hyperlegible Next'/);
    expect(css).toMatch(/:root\[data-font='opendyslexic'\] \{ font-family: 'OpenDyslexic'/);
  });
});

describe('reading settings: panel', () => {
  it('opens from the header and closes with Escape, focus back on the button', () => {
    render(<App />);
    const button = screen.getByRole('button', { name: 'Reading settings' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    openPanel();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(screen.getByRole('group', { name: 'Reading settings' }), { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Reading settings' })).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('closes on a click outside, not on a click inside', () => {
    render(<App />);
    const panel = openPanel();
    fireEvent.mouseDown(panel.getByText('Text size'));
    expect(screen.queryByRole('group', { name: 'Reading settings' })).not.toBeNull();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('group', { name: 'Reading settings' })).toBeNull();
  });

  it('text size steps through 100–150 % and stops at both ends', () => {
    render(<App />);
    const panel = openPanel();
    const smaller = panel.getByRole('button', { name: 'Smaller text' }) as HTMLButtonElement;
    const larger = panel.getByRole('button', { name: 'Larger text' }) as HTMLButtonElement;
    expect(smaller.disabled).toBe(true);
    const seen = [];
    for (let i = 0; i < 3; i++) {
      fireEvent.click(larger);
      seen.push(panel.getByRole('status').textContent);
    }
    expect(seen).toEqual(['115%', '130%', '150%']);
    expect(larger.disabled).toBe(true);
    expect(attrs().size).toBe('150');
    fireEvent.click(smaller);
    expect(attrs().size).toBe('130');
  });

  it('spacing and font are radio groups; Reset goes back to the defaults', () => {
    render(<App />);
    const panel = openPanel();
    const reset = panel.getByRole('button', { name: 'Reset' }) as HTMLButtonElement;
    expect(reset.disabled).toBe(true);
    fireEvent.click(within(panel.getByRole('group', { name: 'Spacing' })).getByRole('radio', { name: 'Wide' }));
    fireEvent.click(within(panel.getByRole('group', { name: 'Font' })).getByRole('radio', { name: 'OpenDyslexic' }));
    expect(attrs()).toEqual({ size: undefined, spacing: 'wide', font: 'opendyslexic' });
    expect(stored()).toEqual({ size: 100, spacing: 'wide', font: 'opendyslexic' });
    expect((panel.getByRole('radio', { name: 'Atkinson Hyperlegible' }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(reset);
    expect(attrs()).toEqual({ size: undefined, spacing: undefined, font: undefined });
    expect((panel.getByRole('radio', { name: 'System' }) as HTMLInputElement).checked).toBe(true);
    expect((panel.getByRole('radio', { name: 'Normal' }) as HTMLInputElement).checked).toBe(true);
  });

  it('starts with the saved settings', () => {
    localStorage.setItem(READING_KEY, JSON.stringify({ size: 115, spacing: 'normal', font: 'atkinson' }));
    render(<App />);
    expect(attrs()).toEqual({ size: '115', spacing: undefined, font: 'atkinson' });
    const panel = openPanel();
    expect(panel.getByRole('status').textContent).toBe('115%');
    expect((panel.getByRole('radio', { name: 'Atkinson Hyperlegible' }) as HTMLInputElement).checked).toBe(true);
  });

  it('says in Cyrillic and Arabic that those letters keep the system font', () => {
    localStorage.setItem('jobsuche:lang', 'ru');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Настройки чтения' }));
    expect(screen.getByText(/кириллица остаётся системным шрифтом/)).toBeTruthy();
    cleanup();
    localStorage.setItem('jobsuche:lang', 'de');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Leseeinstellungen' }));
    expect(document.querySelector('.reading-note')).toBeNull();
  });
});
