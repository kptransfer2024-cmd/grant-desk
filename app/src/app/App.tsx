import { useEffect, useRef } from 'react';
import { formatDate, SNAPSHOT_DATE } from '../domain/dates';
import { HowItWorksPage } from '../features/architecture/HowItWorksPage';
import { KnowledgePage } from '../features/knowledge/KnowledgePage';
import { OpportunitiesPage } from '../features/opportunities/OpportunitiesPage';
import { SourcesPage } from '../features/sources/SourcesPage';
import { TrackerPage } from '../features/tracker/TrackerPage';
import { resumeHref, useRoute, type Page } from './router';
import { useStore } from './store';

const NAV: [Page, string][] = [
  ['opportunities', 'Opportunities'], ['knowledge', 'Knowledge'], ['sources', 'Sources'], ['tracker', 'Tracker'], ['how-it-works', 'How it works'],
];

export function App() {
  const { page } = useRoute();
  const { asOf, setDateMode, storageWarning } = useStore();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const label = NAV.find(([p]) => p === page)![1];

  useEffect(() => {
    document.title = `${label} · Grant Desk`;
    if (first.current) { first.current = false; return; }
    main.current?.focus();
    window.scrollTo(0, 0);
  }, [label]);

  return (
    <>
      <button type="button" className="skip" onClick={() => main.current?.focus()}>Skip to content</button>
      <header className="masthead">
        <div className="bar">
          <span className="brand">Grant Desk</span>
          <nav aria-label="Main">
            {NAV.map(([p, text]) => <a key={p} href={resumeHref(p)} aria-current={p === page ? 'page' : undefined}>{text}</a>)}
          </nav>
        </div>
      </header>
      <aside className="context" aria-label="Demo status">
        <div className="bar">
          <p>Rule-based demo · no live calls or submission · evidence checked {formatDate(SNAPSHOT_DATE)}</p>
          <label>
            Judge dates as of{' '}
            <select value={asOf.mode} onChange={(e) => setDateMode(e.target.value === 'current' ? 'current' : 'snapshot')}>
              <option value="snapshot">{formatDate(SNAPSHOT_DATE)} (snapshot)</option>
              <option value="current">Today's date</option>
            </select>
          </label>
        </div>
      </aside>
      {asOf.mode === 'current' && (
        <p className="notice">Dates now use today, {formatDate(asOf.date)}. Sponsor facts are still from the {formatDate(SNAPSHOT_DATE)} check, so re-verify them before acting.</p>
      )}
      {storageWarning && <p className="notice warn" role="alert">{storageWarning}</p>}
      <main ref={main} tabIndex={-1} className="page">
        {page === 'opportunities' && <OpportunitiesPage />}
        {page === 'knowledge' && <KnowledgePage />}
        {page === 'sources' && <SourcesPage />}
        {page === 'tracker' && <TrackerPage />}
        {page === 'how-it-works' && <HowItWorksPage />}
      </main>
      <footer className="page foot">
        <p>A student proof of concept, not an official university system. Edits stay in this browser, unencrypted. Do not enter confidential or personal information.</p>
      </footer>
    </>
  );
}
