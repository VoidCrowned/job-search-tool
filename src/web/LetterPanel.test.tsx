// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from './App.tsx';
import { clearJobDetailsCache } from './jobDetails.ts';
import { fakeApi } from './testing/fakeApi.ts';
import { emptyProfile } from '../shared/profile.ts';
import type { LetterFile, LetterVersion } from '../shared/letter.ts';
import detailsFixture from '../api/fixtures/details.json';
import searchFixture from '../api/fixtures/search.json';

const ref = detailsFixture.referenznummer;
let file: LetterFile;
let profile = emptyProfile();

/** A tiny in-memory version of the server's letter routes. */
function letterServer() {
  return fakeApi({
    '/api/profile': () => profile,
    [`/api/letters/${ref}/generate`]: (_url, init) => {
      const { language } = JSON.parse(init!.body as string) as { language: string };
      const lang = language === 'en' ? 'en' : 'de';
      return add({ source: 'template', language: lang, text: `Template ${lang}\n[Dein Name]` });
    },
    [`/api/letters/${ref}/versions`]: (_url, init) => {
      const { text, language } = JSON.parse(init!.body as string) as { text: string; language: 'de' | 'en' };
      return add({ source: 'edit', language, text });
    },
    [`/api/letters/${ref}`]: () => file,
  });
}

function add(v: Omit<LetterVersion, 'id' | 'createdAt'>) {
  const version = { id: String(file.versions.length + 1), createdAt: '2026-11-24T12:00:00Z', ...v };
  file = { ...file, versions: [...file.versions, version] };
  return { file, version };
}

const panel = () => within(document.getElementById('letter')!);
const history = () => within(document.querySelector<HTMLElement>('.letter-history')!);

beforeEach(() => {
  file = { refnr: ref, jobTitle: '', versions: [] };
  profile = emptyProfile();
  window.history.replaceState(null, '', `/job/${ref}`);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  clearJobDetailsCache();
  sessionStorage.clear();
});

describe('letter panel', () => {
  it('starts closed and opens on request', async () => {
    letterServer();
    render(<App />);
    const open = await screen.findByText('Write application');
    expect(screen.queryByText('Fill template')).toBeNull();
    fireEvent.click(open);
    expect(await panel().findByText('Fill template')).toBeTruthy();
    expect(panel().getByText(/Your profile is empty/)).toBeTruthy();
  });

  it('fills a template, shows placeholders left, saves edits and copies', async () => {
    letterServer();
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    profile = { ...emptyProfile(), name: 'Void' };
    render(<App />);
    fireEvent.click(await screen.findByText('Write application'));
    fireEvent.change(await panel().findByLabelText('Letter language'), { target: { value: 'en' } });
    fireEvent.click(panel().getByText('Fill template'));
    const box = (await panel().findByLabelText('Letter text')) as HTMLTextAreaElement;
    expect(box.value).toBe('Template en\n[Dein Name]');
    expect(panel().getByText(/1 placeholder left/)).toBeTruthy();
    expect(panel().queryByText(/Your profile is empty/)).toBeNull();

    fireEvent.change(box, { target: { value: 'Final letter' } });
    expect(panel().getByText('Unsaved changes')).toBeTruthy();
    fireEvent.click(panel().getByText('Save changes'));
    expect(await panel().findByText('Saved.')).toBeTruthy();
    expect(file.versions.map((v) => v.source)).toEqual(['template', 'edit']);
    expect(file.versions[1]).toMatchObject({ text: 'Final letter', language: 'en' });

    const copyButton = panel().getByText('Copy').closest('button')!;
    const shown = () => copyButton.querySelector('.stable-label > span:not(.stable-label-hidden)')?.textContent?.trim();
    expect(shown()).toBe('Copy');
    fireEvent.click(copyButton);
    await waitFor(() => expect(shown()).toBe('Copied'));
    expect(copyButton.querySelector('svg')).toBeTruthy();
    await waitFor(() => expect(shown()).toBe('Copy'), { timeout: 3000 });
    expect(writeText).toHaveBeenCalledWith('Final letter');
  });

  it('opens straight away with the latest saved letter', async () => {
    file = { refnr: ref, jobTitle: 'x', versions: [] };
    add({ source: 'template', language: 'de', text: 'Old' });
    add({ source: 'edit', language: 'de', text: 'Newest' });
    letterServer();
    render(<App />);
    expect(((await screen.findByLabelText('Letter text')) as HTMLTextAreaElement).value).toBe('Newest');
  });

  it('asks before replacing unsaved changes', async () => {
    add({ source: 'template', language: 'de', text: 'Saved text' });
    letterServer();
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    render(<App />);
    const box = (await screen.findByLabelText('Letter text')) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'My edits' } });
    fireEvent.click(panel().getByText('Fill template'));
    expect(confirm).toHaveBeenCalled();
    expect(box.value).toBe('My edits');
    expect(file.versions).toHaveLength(1);
  });

  it('shows server errors', async () => {
    fakeApi({ [`/api/letters/${ref}/generate`]: () => new Response(JSON.stringify({ error: 'x' }), { status: 502 }) });
    render(<App />);
    fireEvent.click(await screen.findByText('Write application'));
    fireEvent.click(await panel().findByText('Fill template'));
    expect(await panel().findByText(/not answering right now/)).toBeTruthy();
  });

  it('expanded cards link to the letter section', async () => {
    window.history.replaceState(null, '', '/?was=Pflege');
    letterServer();
    render(<App />);
    const first = searchFixture.ergebnisliste[0];
    fireEvent.click(await screen.findByText(first.stellenangebotsTitel));
    const link = await within(screen.getByText(first.stellenangebotsTitel).closest('li')!).findByText('Write application');
    expect(link.getAttribute('href')).toBe(`/job/${first.referenznummer}#letter`);
  });

  it('lists earlier versions, newest first, and opens one to continue from it', async () => {
    add({ source: 'template', language: 'de', text: 'First draft' });
    add({ source: 'edit', language: 'de', text: 'Second draft' });
    letterServer();
    render(<App />);
    const box = (await screen.findByLabelText('Letter text')) as HTMLTextAreaElement;
    expect(box.value).toBe('Second draft');
    fireEvent.click(panel().getByText('Earlier versions (2)'));
    const items = history().getAllByRole('listitem');
    expect(items[0].textContent).toContain('Edited');
    expect(items[0].textContent).toContain('(shown)');
    expect(items[1].textContent).toContain('Template');

    fireEvent.click(within(items[1]).getByRole('button'));
    expect(box.value).toBe('First draft');
    // Continuing from the old version and saving adds a third version; nothing is overwritten.
    fireEvent.change(box, { target: { value: 'First draft, improved' } });
    fireEvent.click(panel().getByText('Save changes'));
    expect(await panel().findByText('Saved.')).toBeTruthy();
    expect(file.versions.map((v) => v.text)).toEqual(['First draft', 'Second draft', 'First draft, improved']);
    expect(panel().getByText('Earlier versions (3)')).toBeTruthy();
  });

  it('asks before switching versions with unsaved changes', async () => {
    add({ source: 'template', language: 'de', text: 'A' });
    add({ source: 'edit', language: 'de', text: 'B' });
    letterServer();
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    render(<App />);
    const box = (await screen.findByLabelText('Letter text')) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'B changed' } });
    fireEvent.click(panel().getByText('Earlier versions (2)'));
    fireEvent.click(within(history().getAllByRole('listitem')[1]).getByRole('button'));
    expect(confirm).toHaveBeenCalled();
    expect(box.value).toBe('B changed');
  });

  it('hides the history while there is only one version', async () => {
    add({ source: 'template', language: 'de', text: 'Only' });
    letterServer();
    render(<App />);
    await screen.findByLabelText('Letter text');
    expect(panel().queryByText(/Earlier versions/)).toBeNull();
  });

  it('without a key: only the template, plus a hint how to enable Claude', async () => {
    letterServer();
    render(<App />);
    fireEvent.click(await screen.findByText('Write application'));
    expect(await panel().findByText(/add an OpenRouter or Anthropic API key on your profile page/)).toBeTruthy();
    expect(panel().queryByText('Write with Claude')).toBeNull();
  });

  it('with a key: writes with Claude and shows the cost hint', async () => {
    const calls: unknown[] = [];
    fakeApi({
      '/api/config': () => ({ ai: true, model: 'claude-opus-5-5' }),
      [`/api/letters/${ref}/generate`]: (_url, init) => {
        calls.push(JSON.parse(init!.body as string));
        return add({ source: 'claude', language: 'de', text: 'Letter by Claude', adKeywords: ['Pflege'] });
      },
      [`/api/letters/${ref}`]: () => file,
    });
    render(<App />);
    fireEvent.click(await screen.findByText('Write application'));
    expect(await panel().findByText(/Claude \(claude-opus-5-5\) writes the letter.*about 8 cents/)).toBeTruthy();
    fireEvent.click(panel().getByText('Write with Claude'));
    expect(((await panel().findByLabelText('Letter text')) as HTMLTextAreaElement).value).toBe('Letter by Claude');
    expect(calls).toEqual([{ language: 'auto', mode: 'ai' }]);
  });

  it('explains a refusal and keeps the template available', async () => {
    fakeApi({
      '/api/config': () => ({ ai: true, model: 'claude-opus-5-5' }),
      [`/api/letters/${ref}/generate`]: () => new Response(JSON.stringify({ error: 'x', code: 'AI_REFUSED' }), { status: 422 }),
    });
    render(<App />);
    fireEvent.click(await screen.findByText('Write application'));
    fireEvent.click(await panel().findByText('Write with Claude'));
    expect(await panel().findByText(/Claude declined to write this letter/)).toBeTruthy();
    expect(panel().getByText('Fill template')).toBeTruthy();
  });

  it('shows the ATS checklist and updates it while editing', async () => {
    file = { refnr: ref, jobTitle: 'Pflegefachkraft (m/w/d)', company: 'Klinikum Nord', versions: [] };
    add({ source: 'claude', language: 'de', text: 'Kurzer Text 🚀 [Dein Name]', adKeywords: ['Pflegeplanung', 'Teamarbeit'] });
    letterServer();
    render(<App />);
    const box = (await screen.findByLabelText('Letter text')) as HTMLTextAreaElement;
    const state = (id: string) => document.querySelector(`[data-check="${id}"]`)?.className;
    expect(panel().getByText('ATS check')).toBeTruthy();
    expect(state('symbols')).toBe('ats-fix');
    expect(state('placeholders')).toBe('ats-fix');
    expect(state('company')).toBe('ats-fix');
    expect(panel().getByText(/Key terms from the ad: 0 of 2/)).toBeTruthy();
    expect(panel().getByText(/Missing: Pflegeplanung, Teamarbeit/)).toBeTruthy();

    const words = Array.from({ length: 220 }, (_, i) => `wort${i}`).join(' ');
    fireEvent.change(box, { target: { value: `Bewerbung als Pflegefachkraft bei Klinikum Nord\n${words}\nPflegeplanung und Teamarbeit` } });
    for (const id of ['length', 'plainText', 'symbols', 'placeholders', 'company', 'jobTitle', 'keywords']) expect(state(id)).toBe('ats-ok');
  });

  it('keeps using Claude keywords after an edit, and explains their absence for templates', async () => {
    add({ source: 'template', language: 'de', text: 'Vorlage' });
    letterServer();
    render(<App />);
    await screen.findByLabelText('Letter text');
    expect(panel().getByText(/only checked for letters written by Claude/)).toBeTruthy();
    cleanup();
    file = { refnr: ref, jobTitle: 'x', versions: [] };
    add({ source: 'claude', language: 'de', text: 'Claude', adKeywords: ['Pflege'] });
    add({ source: 'edit', language: 'de', text: 'Edited Pflege' });
    letterServer();
    render(<App />);
    await screen.findByLabelText('Letter text');
    expect(panel().getByText(/Key terms from the ad: 1 of 1/)).toBeTruthy();
  });

  it('lists what Claude left out in the blue box, not in the letter, also after an edit', async () => {
    add({ source: 'claude', language: 'de', text: 'Fertiger Brief', missing: ['Umzug nach Berlin', 'Erfahrung mit OpenShift'] });
    letterServer();
    render(<App />);
    const textarea = (await screen.findByLabelText('Letter text')) as HTMLTextAreaElement;
    expect(textarea.value).toBe('Fertiger Brief');
    const box = within(document.querySelector<HTMLElement>('.letter-notes')!);
    expect(box.getByText(/Claude left it out of the letter/)).toBeTruthy();
    expect(box.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Umzug nach Berlin', 'Erfahrung mit OpenShift']);
    fireEvent.change(textarea, { target: { value: 'Fertiger Brief, bearbeitet' } });
    fireEvent.click(panel().getByText('Save changes'));
    await panel().findByText('Saved.');
    expect(document.querySelectorAll('.letter-notes li')).toHaveLength(2);
  });

  it('regenerates with the ticked points, keeping earlier confirmed ones', async () => {
    const calls: unknown[] = [];
    add({ source: 'claude', language: 'en', text: 'First letter', missing: ['Willing to relocate', 'OpenShift experience'], confirmed: ['Driving licence'] });
    fakeApi({
      '/api/config': () => ({ ai: true, model: 'claude-opus-5-5' }),
      '/api/profile': () => profile,
      [`/api/letters/${ref}/generate`]: (_url, init) => {
        calls.push(JSON.parse(init!.body as string));
        return add({ source: 'claude', language: 'en', text: 'Second letter', missing: ['OpenShift experience'] });
      },
      [`/api/letters/${ref}`]: () => file,
    });
    render(<App />);
    await screen.findByLabelText('Letter text');
    const box = () => within(document.querySelector<HTMLElement>('.letter-notes')!);
    expect(box().getByText(/Check entries you'd like included, then hit Regenerate/)).toBeTruthy();
    const regenerate = box().getByText('Regenerate') as HTMLButtonElement;
    expect(regenerate.disabled).toBe(true);
    fireEvent.click(box().getByLabelText('Willing to relocate'));
    expect(regenerate.disabled).toBe(false);
    fireEvent.click(regenerate);
    expect(((await panel().findByDisplayValue('Second letter')) as HTMLTextAreaElement).value).toBe('Second letter');
    expect(calls).toEqual([{ language: 'en', mode: 'ai', confirmed: ['Driving licence', 'Willing to relocate'] }]);
    expect((box().getByLabelText('OpenShift experience') as HTMLInputElement).checked).toBe(false);
    expect(box().queryByLabelText('Willing to relocate')).toBeNull();
  });

  it('sends per-letter instructions with Claude letters, and keeps them for the next one', async () => {
    const calls: unknown[] = [];
    add({ source: 'claude', language: 'de', text: 'First letter', instructions: 'Mention my driving licence.' });
    fakeApi({
      '/api/config': () => ({ ai: true, model: 'claude-opus-5-5' }),
      '/api/profile': () => profile,
      [`/api/letters/${ref}/generate`]: (_url, init) => {
        const body = JSON.parse(init!.body as string) as { instructions?: string };
        calls.push(body);
        return add({ source: 'claude', language: 'de', text: 'Next letter', instructions: body.instructions });
      },
      [`/api/letters/${ref}`]: () => file,
    });
    render(<App />);
    await screen.findByLabelText('Letter text');
    const box = panel().getByLabelText('Instructions for this letter (optional)') as HTMLTextAreaElement;
    expect(box.value).toBe('Mention my driving licence.');
    expect(box.closest('details')?.open).toBe(true);
    fireEvent.change(box, { target: { value: 'Keep it under 300 words.' } });
    fireEvent.click(panel().getByText('Write with Claude'));
    await panel().findByDisplayValue('Next letter');
    expect(calls).toEqual([{ language: 'auto', mode: 'ai', instructions: 'Keep it under 300 words.' }]);
    fireEvent.click(panel().getByText('Fill template'));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toEqual({ language: 'auto', mode: 'template' });
  });

  it('shows no box for a Claude letter without notes', async () => {
    add({ source: 'claude', language: 'de', text: 'Fertiger Brief' });
    letterServer();
    render(<App />);
    await screen.findByLabelText('Letter text');
    expect(document.querySelector('.letter-notes')).toBeNull();
  });

  it('names OpenRouter in the hint when it is the provider', async () => {
    fakeApi({ '/api/config': () => ({ ai: true, model: 'anthropic/claude-opus-5.5', provider: 'openrouter' }) });
    render(<App />);
    fireEvent.click(await screen.findByText('Write application'));
    expect(await panel().findByText(/anthropic\/claude-opus-5\.5 via OpenRouter/)).toBeTruthy();
  });
});
