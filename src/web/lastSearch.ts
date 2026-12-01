// Remembers the last search (per tab) so "Back to results" works even after opening a job in a new tab.
const KEY = 'jobsuche:lastSearch';

export function rememberSearch(search: string) {
  try {
    sessionStorage.setItem(KEY, search);
  } catch {
    // Storage can be unavailable (private mode); the back link then goes to an empty search.
  }
}

export function lastSearchHref(): string {
  try {
    return `/${sessionStorage.getItem(KEY) ?? ''}`;
  } catch {
    return '/';
  }
}

// The search form's typed but not yet searched input (per tab), so leaving the page and coming back keeps it.
const DRAFT_KEY = 'jobsuche:searchDraft';

/** Stores the form input `draft` (as a query string) for the search page at `search`. */
export function rememberDraft(search: string, draft: string) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ search, draft }));
  } catch {
    // Storage unavailable: the form just shows the search from the address.
  }
}

/** The stored form input for the search page at `search`, if any. */
export function readDraft(search: string): string | undefined {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    const saved = raw ? (JSON.parse(raw) as { search?: unknown; draft?: unknown }) : undefined;
    if (saved?.search === search && typeof saved.draft === 'string') return saved.draft;
  } catch {
    // Unreadable: ignore.
  }
  return undefined;
}
