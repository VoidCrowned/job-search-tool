import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from './app.ts';
import { createStorage } from './storage.ts';
import { emptyProfile } from '../shared/profile.ts';
import type { JobsucheClient } from '../api/client.ts';

let dir: string;
const app = () => createApp({ client: {} as JobsucheClient, storage: createStorage(dir) });
const send = (method: string, path: string, body: unknown) =>
  app().request(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'jobsuche-test-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('saved searches API', () => {
  it('starts empty, saves to data/searches.json and reads it back', async () => {
    expect(await (await app().request('/api/searches')).json()).toEqual([]);
    const res = await send('PUT', '/api/searches', [{ query: 'wo=Hamburg&was=Pflege&page=2', savedAt: '2026-12-01T10:00:00Z' }, { query: 'umkreis=5' }]);
    const saved = [{ query: 'was=Pflege&wo=Hamburg', savedAt: '2026-12-01T10:00:00Z' }];
    expect(await res.json()).toEqual(saved);
    expect(JSON.parse(await readFile(join(dir, 'searches.json'), 'utf8'))).toEqual(saved);
    expect(await (await app().request('/api/searches')).json()).toEqual(saved);
  });

  it('refuses anything but a list', async () => {
    expect((await send('PUT', '/api/searches', { query: 'was=Pflege' })).status).toBe(400);
  });

  it('is part of the backup, and importing adds to the existing searches', async () => {
    await send('PUT', '/api/searches', [{ query: 'was=Pflege', savedAt: '' }]);
    const exported = (await (await app().request('/api/backup')).json()) as { searches: unknown[] };
    expect(exported.searches).toEqual([{ query: 'was=Pflege', savedAt: '' }]);
    const backup = { app: 'job-search-tool', version: 1, profile: emptyProfile(), letters: [], searches: [{ query: 'was=Koch', savedAt: '' }, { query: 'was=Pflege', savedAt: '' }] };
    expect((await send('POST', '/api/backup', backup)).status).toBe(200);
    expect(await (await app().request('/api/searches')).json()).toEqual([
      { query: 'was=Pflege', savedAt: '' },
      { query: 'was=Koch', savedAt: '' },
    ]);
  });
});
