import { I18nProvider, LanguageSelect, MACHINE_TRANSLATED, useI18n, useT } from './i18n/index.tsx';
import { JobPage } from './JobPage.tsx';
import { ProfilePage } from './ProfilePage.tsx';
import { AboutPage } from './AboutPage.tsx';
import { isHosted } from './backend/index.ts';
import { lastSearchHref } from './lastSearch.ts';
import { resetResultsScroll } from './resultsView.ts';
import { SearchPage } from './SearchPage.tsx';
import { SavedSearchesPage } from './SavedSearches.tsx';
import { ThemeSelect } from './theme.tsx';
import { ReadingSelect } from './reading.tsx';
import { appHref, onLinkClick, useLocation } from './router.ts';

function Route({ pathname, search }: { pathname: string; search: string }) {
  const t = useT();
  if (pathname === '/') return <SearchPage search={search} />;
  if (pathname === '/profile') return <ProfilePage />;
  if (pathname === '/saved') return <SavedSearchesPage />;
  if (pathname === '/about' && isHosted) return <AboutPage />;
  const job = /^\/job\/([^/]+)$/.exec(pathname);
  if (job) {
    const refnr = decodeURIComponent(job[1]);
    return <JobPage key={refnr} refnr={refnr} />;
  }
  return (
    <p className="error">
      {t.app.notFound}{' '}
      <a href={appHref('/')} onClick={onLinkClick}>
        {t.app.backToSearch}
      </a>
    </p>
  );
}

/**
 * The header's "Job search": the same search with the same cards open, but at the top of the page.
 * (Only "Back to results" and the browser's Back button bring back the old scroll position.)
 */
function openSearchFresh(e: React.MouseEvent<HTMLAnchorElement>) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  resetResultsScroll();
  if (window.location.pathname === appHref('/')) {
    // Already on the search: navigating would save and keep the view, so just go to the top.
    e.preventDefault();
    window.scrollTo(0, 0);
    return;
  }
  onLinkClick(e);
}

function Shell() {
  const { t, lang } = useI18n();
  const location = useLocation();
  const onProfile = location.pathname === '/profile';
  const onSaved = location.pathname === '/saved';
  // "Job search" goes back to the last search of this tab, not to an empty one.
  const searchHref = location.pathname === '/' ? `/${location.search}` : lastSearchHref();

  return (
    <div className="page">
      <header className="site-header">
        {/* Pages on the left, settings (language, theme) on the right. */}
        <nav className="site-nav" aria-label={t.app.navigation}>
          <a href={appHref(searchHref)} onClick={openSearchFresh} className="nav-link" aria-current={onProfile || onSaved ? undefined : 'page'}>
            {t.app.jobSearch}
          </a>
          <span className="nav-separator" aria-hidden="true">
            |
          </span>
          <a href={appHref('/profile')} onClick={onLinkClick} className="nav-link" aria-current={onProfile ? 'page' : undefined}>
            {t.app.profile}
          </a>
          <span className="nav-separator" aria-hidden="true">
            |
          </span>
          <a href={appHref('/saved')} onClick={onLinkClick} className="nav-link" aria-current={onSaved ? 'page' : undefined}>
            {t.app.savedSearches}
          </a>
        </nav>
        <div className="header-controls">
          <LanguageSelect />
          <ReadingSelect />
          <ThemeSelect />
        </div>
      </header>
      <main>
        <Route pathname={location.pathname} search={location.search} />
      </main>
      <footer className="site-footer">
        {t.app.dataSource} <a href="https://www.arbeitsagentur.de/jobsuche/">Bundesagentur für Arbeit</a>
        {isHosted && (
          <>
            {' · '}
            {t.app.staysInBrowser}{' '}
            <a href={appHref('/about')} onClick={onLinkClick}>
              {t.app.privacy}
            </a>
          </>
        )}
        {MACHINE_TRANSLATED.has(lang) && <p className="machine-notice">{t.app.machineNotice}</p>}
      </footer>
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <Shell />
    </I18nProvider>
  );
}
