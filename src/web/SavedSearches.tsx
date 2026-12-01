// Saved searches (#107): the Save button above the results, the buttons on the start page, and their own page.
import { RemoveIcon, SearchIcon, StarFilledIcon, StarIcon } from './ButtonIcons.tsx';
import { useEffect } from 'react';
import { parseSearchParams } from '../api/params.ts';
import { MAX_SAVED_SEARCHES, searchLabel, type SavedSearch } from '../shared/savedSearches.ts';
import { errorText } from './api.ts';
import { formatDate } from './format.ts';
import { useT } from './i18n/index.tsx';
import type { Messages } from './i18n/en.ts';
import { appHref, onLinkClick } from './router.ts';
import { isSaved, removeSearch, saveSearch, useSavedSearches } from './savedSearchStore.ts';
import { TextSkeleton } from './Skeleton.tsx';

const searchHref = (s: SavedSearch) => appHref(`/?${s.query}`);

/** The filters of a saved search in words, e.g. "50 km · Part-time · Last 7 days". */
export function describeFilters(query: string, t: Messages): string {
  const p = parseSearchParams(new URLSearchParams(query)).params;
  const parts: string[] = [];
  if (p.umkreis !== undefined) parts.push(p.umkreis === 0 ? t.search.radiusOnlyPlace : t.search.km(p.umkreis));
  if (p.berufsfeld && (p.was || p.wo)) parts.push(p.berufsfeld);
  if (p.arbeitgeber && (p.was || p.wo || p.berufsfeld)) parts.push(p.arbeitgeber);
  if (p.angebotsart) parts.push(t.options.angebotsart[p.angebotsart]);
  for (const v of p.arbeitszeit ?? []) parts.push(t.options.arbeitszeit[v]);
  for (const v of p.befristung ?? []) parts.push(t.options.befristung[v]);
  if (p.veroeffentlichtseit !== undefined) parts.push(t.search.publishedWithin[p.veroeffentlichtseit] ?? `${t.search.published}: ${p.veroeffentlichtseit}`);
  if (p.zeitarbeit) parts.push(t.search.includeTempAgencies);
  return parts.join(' · ') || t.saved.noFilters;
}

/** On the results' count line: saves the search shown, or removes it again. */
export function SaveSearchButton({ query }: { query: string }) {
  const t = useT();
  const { searches, error } = useSavedSearches();
  const saved = isSaved(searches, query);
  const full = !saved && (searches?.length ?? 0) >= MAX_SAVED_SEARCHES;
  return (
    <span className="save-search">
      {error && <span className="error">{errorText(error, t)}</span>}
      <button
        type="button"
        className="primary small"
        disabled={!searches || full}
        aria-pressed={saved}
        title={saved ? t.saved.isSavedTitle : full ? t.saved.fullTitle : undefined}
        onClick={() => void (saved ? removeSearch(query) : saveSearch(query))}
      >
        {saved || full ? <StarFilledIcon /> : <StarIcon />}
        {saved ? t.saved.isSaved : full ? t.saved.full(MAX_SAVED_SEARCHES) : t.saved.save}
      </button>
    </span>
  );
}

/** The start page's buttons: one per saved search, each with an × to remove it. */
export function SavedSearchButtons({ searches }: { searches: SavedSearch[] }) {
  const t = useT();
  return (
    <ul className="examples" aria-label={t.saved.list}>
      {searches.map((s) => {
        const label = searchLabel(s.query);
        return (
          <li key={s.query} className="saved-chip">
            <a className="button" href={searchHref(s)} onClick={onLinkClick} title={describeFilters(s.query, t)}>
              <SearchIcon />
              {label}
            </a>
            <button type="button" className="chip-remove" aria-label={t.saved.removeLabel(label)} title={t.saved.removeLabel(label)} onClick={() => void removeSearch(s.query)}>
              ×
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function SavedSearchesPage() {
  const t = useT();
  const { searches, error } = useSavedSearches();

  useEffect(() => {
    document.title = t.app.pageTitle(t.saved.title);
  }, [t]);

  return (
    <article className="saved-page">
      <h1>{t.saved.title}</h1>
      <p className="hint">{t.saved.intro(MAX_SAVED_SEARCHES)}</p>
      {error && <p className="error">{errorText(error, t)}</p>}
      {!searches && <TextSkeleton label={t.saved.loading} lines={4} />}
      {searches?.length === 0 && !error && <p>{t.saved.empty}</p>}
      {searches && searches.length > 0 && (
        <ul className="saved-list" aria-label={t.saved.list}>
          {searches.map((s) => {
            const label = searchLabel(s.query);
            const date = formatDate(s.savedAt || undefined, t);
            return (
              <li key={s.query} className="saved-row">
                <div className="saved-text">
                  <a className="saved-title" href={searchHref(s)} onClick={onLinkClick}>
                    {label}
                  </a>
                  <div className="saved-meta">
                    {describeFilters(s.query, t)}
                    {date && ` · ${t.saved.savedOn(date)}`}
                  </div>
                </div>
                <button type="button" className="small-button danger" aria-label={t.saved.removeLabel(label)} onClick={() => void removeSearch(s.query)}>
                  <RemoveIcon />
                  {t.saved.remove}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
