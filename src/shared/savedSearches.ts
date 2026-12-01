// Saved searches (#107): a search with all its filters, kept so it can be run again with one click.
// Shared by the server (validation, storage), the browser backend and the web app.
import { parseSearchParams, toAppQuery, withAppDefaults, type SearchParams } from '../api/params.ts';

/** Enough for a row of buttons on the start page. */
export const MAX_SAVED_SEARCHES = 20;
const MAX_QUERY_LENGTH = 2000;

export interface SavedSearch {
  /** The app query without the page number, e.g. "was=Pflege&wo=Hamburg&umkreis=50". Also its identity. */
  query: string;
  savedAt: string;
}

export function hasSearchTerms(p: SearchParams): boolean {
  return Boolean(p.was || p.wo || p.berufsfeld || p.arbeitgeber);
}

/** The same search always gives the same string: filters in a fixed order, no page, defaults left out. */
export function normaliseQuery(search: string | URLSearchParams): string | undefined {
  const raw = typeof search === 'string' ? new URLSearchParams(search.replace(/^\?/, '')) : search;
  const params = withAppDefaults(parseSearchParams(raw).params);
  if (!hasSearchTerms(params)) return undefined;
  return toAppQuery({ ...params, page: 1 }).toString();
}

/** The button text: "what, where", or whatever the search has instead. */
export function searchLabel(query: string): string {
  const p = parseSearchParams(new URLSearchParams(query)).params;
  return [p.was, p.wo].filter(Boolean).join(', ') || [p.berufsfeld, p.arbeitgeber].filter(Boolean).join(', ') || query;
}

/** Checks untrusted input (request body, stored file, backup). Broken or duplicate entries are dropped. */
export function parseSavedSearches(input: unknown): SavedSearch[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: SavedSearch[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const { query, savedAt } = item as Record<string, unknown>;
    if (typeof query !== 'string' || query.length > MAX_QUERY_LENGTH) continue;
    const normalised = normaliseQuery(query);
    if (!normalised || seen.has(normalised)) continue;
    seen.add(normalised);
    out.push({ query: normalised, savedAt: typeof savedAt === 'string' && !Number.isNaN(Date.parse(savedAt)) ? savedAt : '' });
    if (out.length === MAX_SAVED_SEARCHES) break;
  }
  return out;
}

/** Adds imported searches after the existing ones; a search already there is not added twice. */
export function mergeSavedSearches(existing: SavedSearch[], imported: SavedSearch[]): SavedSearch[] {
  return parseSavedSearches([...existing, ...imported]);
}
