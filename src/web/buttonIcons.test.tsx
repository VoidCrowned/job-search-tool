// @vitest-environment jsdom
// Every button-styled element carries an icon (ButtonIcons.tsx) in front of its text.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { App } from './App.tsx';
import { fakeApi } from './testing/fakeApi.ts';
import searchFixture from '../api/fixtures/search.json';

const BUTTONS = 'button.primary, .button, .small-button';

function withoutIcon(): string[] {
  return [...document.querySelectorAll<HTMLElement>(BUTTONS)].filter((el) => !el.querySelector(':scope > svg.btn-icon')).map((el) => el.textContent ?? '');
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('button icons', () => {
  it('on the start page, the results, the saved searches and the profile', async () => {
    vi.stubGlobal('scrollTo', vi.fn());
    fakeApi({ '/api/searches': () => [{ query: 'was=Pflege', savedAt: '' }], '/api/settings/key': () => ({ set: true, provider: 'openrouter', hint: 'sk-or-…WXYZ' }) });
    for (const path of ['/', '/?was=Pflege&wo=Hamburg', '/saved', '/profile']) {
      window.history.replaceState(null, '', path);
      render(<App />);
      if (path === '/') await screen.findByRole('list', { name: 'Your saved searches' });
      if (path.startsWith('/?')) await screen.findByText(searchFixture.ergebnisliste[0].stellenangebotsTitel);
      if (path === '/saved') await screen.findByRole('button', { name: /Remove saved search/ });
      if (path === '/profile') await screen.findByText('Remove key');
      expect(document.querySelectorAll(BUTTONS).length).toBeGreaterThan(0);
      expect({ path, withoutIcon: withoutIcon() }).toEqual({ path, withoutIcon: [] });
      cleanup();
    }
  });
});
