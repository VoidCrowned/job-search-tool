// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from './App.tsx';
import { json, fakeApi } from './testing/fakeApi.ts';
import { MAX_SAVED_SEARCHES, type SavedSearch } from '../shared/savedSearches.ts';

let stored: SavedSearch[];
let fail = false;

function api() {
  return fakeApi({
    '/api/searches': (_url, init) => {
      if (init?.method !== 'PUT') return stored;
      if (fail) return json({ error: 'Broken.' }, 500);
      stored = JSON.parse(init.body as string) as SavedSearch[];
      return stored;
    },
  });
}

const puts = (fetch: ReturnType<typeof api>) =>
  fetch.mock.calls.filter(([url, init]) => url === '/api/searches' && init?.method === 'PUT').map(([, init]) => JSON.parse(init!.body as string) as SavedSearch[]);

/** The Save button once the saved list has loaded (it is disabled until then). */
async function saveButton() {
  const button = (await screen.findByRole('button', { name: 'Save search' })) as HTMLButtonElement;
  await waitFor(() => expect(button.disabled).toBe(false));
  return button;
}

beforeEach(() => {
  stored = [];
  fail = false;
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('scrollTo', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('saved searches', () => {
  it('saves the search shown, with its filters, and removes it again', async () => {
    window.history.replaceState(null, '', '/?was=Pflege&wo=Hamburg&umkreis=50&arbeitszeit=tz&page=2');
    const fetch = api();
    render(<App />);
    const button = await saveButton();
    fireEvent.click(button);
    await waitFor(() => expect(button.textContent).toBe('Saved ✓'));
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(puts(fetch)[0].map((s) => s.query)).toEqual(['was=Pflege&wo=Hamburg&umkreis=50&arbeitszeit=tz']);
    fireEvent.click(button);
    await waitFor(() => expect(button.textContent).toBe('Save search'));
    expect(stored).toEqual([]);
  });

  it('shows saved searches on the start page instead of the examples, each with a remove button', async () => {
    stored = [{ query: 'was=Pflege&wo=Hamburg&umkreis=50', savedAt: '' }];
    api();
    render(<App />);
    const list = await screen.findByRole('list', { name: 'Your saved searches' });
    expect(screen.getByText(/or use one of your saved searches/)).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Example searches' })).toBeNull();
    const link = within(list).getByRole('link', { name: 'Pflege, Hamburg' });
    expect(link.getAttribute('href')).toBe('/?was=Pflege&wo=Hamburg&umkreis=50');
    expect(link.getAttribute('title')).toBe('50 km');
    fireEvent.click(within(list).getByRole('button', { name: 'Remove saved search “Pflege, Hamburg”' }));
    expect(await screen.findByRole('list', { name: 'Example searches' })).toBeTruthy();
  });

  it('has its own page in the header, with filters, date and Remove', async () => {
    stored = [
      { query: 'was=Pflege&wo=Hamburg&umkreis=50&arbeitszeit=tz', savedAt: '2026-11-30T10:00:00Z' },
      { query: 'was=Koch', savedAt: '' },
    ];
    api();
    render(<App />);
    fireEvent.click(screen.getByRole('link', { name: 'Saved searches' }));
    expect(window.location.pathname).toBe('/saved');
    expect(screen.getByRole('link', { name: 'Saved searches' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Job search' }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Saved searches');
    const list = await screen.findByRole('list', { name: 'Your saved searches' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0].textContent).toContain('50 km · Part-time · Saved 30 Nov 2026');
    expect(rows[1].textContent).toContain('No filters');
    fireEvent.click(within(rows[1]).getByRole('button', { name: 'Remove saved search “Koch”' }));
    await waitFor(() => expect(stored.map((s) => s.query)).toEqual(['was=Pflege&wo=Hamburg&umkreis=50&arbeitszeit=tz']));
    fireEvent.click(within(list).getByRole('button', { name: 'Remove saved search “Pflege, Hamburg”' }));
    expect(await screen.findByText(/No saved searches yet/)).toBeTruthy();
  });

  it(`stops at ${MAX_SAVED_SEARCHES} searches`, async () => {
    stored = Array.from({ length: MAX_SAVED_SEARCHES }, (_, i) => ({ query: `was=Job${i}`, savedAt: '' }));
    window.history.replaceState(null, '', '/?was=Pflege');
    api();
    render(<App />);
    const button = await screen.findByRole('button', { name: `List full (${MAX_SAVED_SEARCHES} of ${MAX_SAVED_SEARCHES})` });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows an error and keeps the old list when saving fails', async () => {
    fail = true;
    window.history.replaceState(null, '', '/?was=Pflege');
    api();
    render(<App />);
    const button = await saveButton();
    fireEvent.click(button);
    expect(await screen.findByText('Something went wrong (500).')).toBeTruthy();
    expect(button.textContent).toBe('Save search');
  });
});
