// @vitest-environment jsdom
// Accessibility check (#127): runs axe-core on every page and its main states, in English and in Arabic
// (right to left), and the start page in every display language. Any violation fails the test.
// Colour contrast is left out here (jsdom does no layout or cascade); themeColours.test.ts checks it for
// both themes. With A11Y_REPORT=<file> the results are also written as JSON (see `npm run a11y:check`).
import { writeFileSync } from 'node:fs';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { App } from './App.tsx';
import { AboutPage } from './AboutPage.tsx';
import { I18nProvider, LANGUAGES, type Lang } from './i18n/index.tsx';
import { clearJobDetailsCache } from './jobDetails.ts';
import { fakeApi } from './testing/fakeApi.ts';
import { emptyProfile } from '../shared/profile.ts';
import type { LetterFile } from '../shared/letter.ts';
import detailsFixture from '../api/fixtures/details.json';
import searchFixture from '../api/fixtures/search.json';

interface Violation {
  rule: string;
  impact: string | null;
  help: string;
  elements: string[];
}
interface PageResult {
  page: string;
  lang: Lang;
  passes: number;
  violations: Violation[];
}

const results: PageResult[] = [];
const ref = detailsFixture.referenznummer;

const letterFile: LetterFile = {
  refnr: ref,
  jobTitle: detailsFixture.stellenangebotsTitel,
  company: detailsFixture.firma,
  versions: [
    {
      id: '1',
      createdAt: '2026-11-24T12:00:00Z',
      source: 'claude',
      language: 'de',
      text: 'Sehr geehrte Damen und Herren,\n\nich bewerbe mich als Pflegefachkraft.\n\nMit freundlichen Grüßen',
      adKeywords: ['Pflegeplanung', 'Teamarbeit'],
      missing: ['I hold a valid driving licence.'],
    },
  ],
};

function api() {
  return fakeApi({
    '/api/config': () => ({ ai: true, model: 'claude-opus-5-5' }),
    '/api/settings/key': () => ({ set: true, provider: 'openrouter', hint: 'sk-or-…WXYZ' }),
    '/api/profile': () => ({ ...emptyProfile(), name: 'Alex Beispiel', city: 'Hamburg' }),
    '/api/searches': () => [
      { query: 'was=Pflege&wo=Hamburg', savedAt: '2026-11-20T10:00:00Z' },
      { query: 'was=Koch&wo=Berlin&umkreis=50', savedAt: '2026-11-21T10:00:00Z' },
    ],
    [`/api/letters/${ref}`]: () => letterFile,
  });
}

/** Runs axe on the whole document and records the result; returns the violations for the assertion. */
async function check(page: string, lang: Lang): Promise<Violation[]> {
  const res = await axe.run(document, { rules: { 'color-contrast': { enabled: false } }, resultTypes: ['violations'] });
  const violations = res.violations.map((v) => ({
    rule: v.id,
    impact: v.impact ?? null,
    help: v.help,
    elements: v.nodes.map((n) => n.target.join(' ')),
  }));
  results.push({ page, lang, passes: res.passes.length, violations });
  return violations;
}

/** Each scenario opens one page state; it resolves once the page has finished loading. */
const SCENARIOS: Record<string, () => Promise<void>> = {
  'search: start page': async () => {
    window.history.replaceState(null, '', '/');
    render(<App />);
    await screen.findByRole('list', { name: /./ });
  },
  'search: results': async () => {
    window.history.replaceState(null, '', '/?was=Pflege&wo=Hamburg');
    render(<App />);
    await screen.findByText(searchFixture.ergebnisliste[0].stellenangebotsTitel);
  },
  'search: card expanded': async () => {
    window.history.replaceState(null, '', '/?was=Pflege&wo=Hamburg');
    render(<App />);
    fireEvent.click(await screen.findByText(searchFixture.ergebnisliste[0].stellenangebotsTitel));
    await screen.findAllByText(/Gemeinsam die Pflege von morgen gestalten/);
  },
  'search: filters open': async () => {
    window.history.replaceState(null, '', '/?was=Pflege');
    render(<App />);
    await screen.findByText(searchFixture.ergebnisliste[0].stellenangebotsTitel);
    document.querySelectorAll('details').forEach((d) => (d.open = true));
  },
  'job page with letter': async () => {
    window.history.replaceState(null, '', `/job/${ref}`);
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: detailsFixture.stellenangebotsTitel });
    await waitFor(() => expect(document.querySelector('#letter textarea')).not.toBeNull());
  },
  profile: async () => {
    window.history.replaceState(null, '', '/profile');
    render(<App />);
    await screen.findByDisplayValue('Alex Beispiel');
  },
  'saved searches': async () => {
    window.history.replaceState(null, '', '/saved');
    render(<App />);
    await screen.findAllByRole('link', { name: /Pflege|Koch/ });
  },
  'reading settings open': async () => {
    window.history.replaceState(null, '', '/?was=Pflege&wo=Hamburg');
    render(<App />);
    await screen.findByText(searchFixture.ergebnisliste[0].stellenangebotsTitel);
    fireEvent.click(document.querySelector<HTMLButtonElement>('.reading-button')!);
    await waitFor(() => expect(document.getElementById('reading-panel')).not.toBeNull());
  },
  'not found': async () => {
    window.history.replaceState(null, '', '/nowhere');
    render(<App />);
  },
  about: async () => {
    // Only routed in the online version, so rendered directly.
    render(
      <I18nProvider>
        <main>
          <AboutPage />
        </main>
      </I18nProvider>,
    );
  },
};

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
  // axe probes a canvas for icon fonts; jsdom has none and would log a warning for every page.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  api();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearJobDetailsCache();
  localStorage.clear();
  sessionStorage.clear();
});
afterAll(() => {
  const file = process.env.A11Y_REPORT;
  if (!file) return;
  const failing = results.filter((r) => r.violations.length > 0);
  writeFileSync(file, JSON.stringify({ ok: failing.length === 0, checked: results.length, failing: failing.length, results }, null, 2));
});

describe('accessibility (axe)', () => {
  it('self-test: catches broken markup', async () => {
    render(
      <main>
        <h1>Test</h1>
        <img src="x.png" />
        <input type="text" />
        <button />
      </main>,
    );
    const res = await axe.run(document, { rules: { 'color-contrast': { enabled: false } }, resultTypes: ['violations'] });
    expect(res.violations.map((v) => v.id).sort()).toEqual(expect.arrayContaining(['button-name', 'image-alt', 'label']));
  });
  for (const lang of ['en', 'ar'] as const) {
    for (const [page, open] of Object.entries(SCENARIOS)) {
      it(`${page} (${lang})`, { timeout: 20_000 }, async () => {
        localStorage.setItem('jobsuche:lang', lang);
        await open();
        expect(await check(page, lang)).toEqual([]);
      });
    }
  }

  for (const lang of (Object.keys(LANGUAGES) as Lang[]).filter((l) => l !== 'en' && l !== 'ar')) {
    it(`search: results (${lang})`, { timeout: 20_000 }, async () => {
      localStorage.setItem('jobsuche:lang', lang);
      await SCENARIOS['search: results']();
      expect(await check('search: results', lang)).toEqual([]);
    });
  }
});
