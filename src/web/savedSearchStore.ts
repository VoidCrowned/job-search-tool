// The saved searches (#107) as shared state: the start page, the results' Save button and the
// "Saved searches" page all show the same list. Loaded once, then changed through save/remove.
import { useSyncExternalStore } from 'react';
import { MAX_SAVED_SEARCHES, normaliseQuery, parseSavedSearches, type SavedSearch } from '../shared/savedSearches.ts';
import { RequestError } from './api.ts';
import { backend } from './backend/index.ts';

export interface SavedSearchState {
  /** undefined while loading. */
  searches?: SavedSearch[];
  error?: RequestError;
}

let state: SavedSearchState = {};
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();

function set(next: SavedSearchState) {
  state = next;
  for (const fn of listeners) fn();
}

const toError = (err: unknown) => (err instanceof RequestError ? err : new RequestError(0, String(err)));

function load() {
  loading ??= backend
    .getSavedSearches()
    .then((list) => set({ searches: parseSavedSearches(list) }))
    .catch((err: unknown) => set({ searches: [], error: toError(err) }));
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  load();
  return () => listeners.delete(fn);
}

export function useSavedSearches(): SavedSearchState {
  return useSyncExternalStore(subscribe, () => state);
}

/** Shows the change straight away; if saving fails, the old list comes back with an error. */
async function replace(next: SavedSearch[]) {
  const before = state.searches ?? [];
  set({ searches: next });
  try {
    set({ searches: parseSavedSearches(await backend.saveSavedSearches(next)) });
  } catch (err) {
    set({ searches: before, error: toError(err) });
  }
}

export function isSaved(searches: SavedSearch[] | undefined, search: string): boolean {
  const query = normaliseQuery(search);
  return Boolean(query && searches?.some((s) => s.query === query));
}

/** Adds the search at the end. Does nothing if it is already saved, has no terms, or the list is full. */
export function saveSearch(search: string, now = new Date()) {
  const list = state.searches ?? [];
  const query = normaliseQuery(search);
  if (!query || list.some((s) => s.query === query) || list.length >= MAX_SAVED_SEARCHES) return Promise.resolve();
  return replace([...list, { query, savedAt: now.toISOString() }]);
}

export function removeSearch(search: string) {
  const query = normaliseQuery(search);
  return replace((state.searches ?? []).filter((s) => s.query !== query));
}

/** Loads the list again, e.g. after a backup was imported. */
export function reloadSavedSearches() {
  loading = undefined;
  if (listeners.size) load();
}

/** Tests only: forget the loaded list, so the next render loads it again. */
export function resetSavedSearches() {
  state = {};
  loading = undefined;
}
