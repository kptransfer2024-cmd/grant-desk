import { useState } from 'react';
import { hrefFor, navigate, useRoute, withParams } from '../../app/router';
import { useStore, type TrackView } from '../../app/store';
import { EligibilityChip, RecommendationChip, RouteChip } from '../../components/ui';
import { classificationLabel, kindLabel, recommendationLabel, workflowLabel } from '../../domain/labels';
import { matchesQuery } from '../../domain/retrieval';
import { CLASSIFICATIONS, RECOMMENDATIONS, WORKFLOW_STATUSES } from '../../domain/types';
import { dueFlags } from '../../domain/workflow';
import { LeadDialog } from './LeadDialog';
import { TrackDetail } from './TrackDetail';

const FILTERS = ['q', 'project', 'kind', 'route', 'rec', 'status'] as const;

export function effortText(t: TrackView): string {
  const { level } = t.screening.effort;
  return level === 'not_applicable' ? 'n/a (closed)' : level === 'unknown' ? 'Unknown' : `${kindLabel(level)} (est.)`;
}

export function OpportunitiesPage() {
  const { tracks, seed, asOf } = useStore();
  const { params } = useRoute();
  const [adding, setAdding] = useState(false);
  const get = (k: string) => params.get(k) ?? '';
  const selected = tracks.find((t) => t.opportunity.id === get('sel'));
  const set = (patch: Record<string, string | null>) => navigate(withParams(patch), true);
  const filtering = FILTERS.some((f) => get(f));

  const shown = tracks.filter((t) => {
    const o = t.opportunity;
    return (!get('project') || t.match.projectIds.includes(get('project')))
      && (!get('kind') || o.kind === get('kind'))
      && (!get('route') || t.screening.route === get('route'))
      && (!get('rec') || t.screening.effective === get('rec'))
      && (!get('status') || t.decision.workflow_status === get('status'))
      && matchesQuery(get('q'), o.id, o.title, o.track, o.kind, o.reason, o.applicant_type, o.fit, o.next_action,
        ...t.projects.flatMap((p) => [p.name, ...p.themes]), ...t.evidence.flatMap((m) => [m.evidence.id, m.evidence.title]));
  });
  const count = (f: (t: TrackView) => boolean) => tracks.filter(f).length;
  const stats: [string, number][] = [
    ['tracks', tracks.length],
    ['to act on', count((t) => ['prepare', 'verify', 'explore_contact'].includes(t.screening.effective))],
    ['closed', count((t) => t.screening.route === 'closed_round')],
    ['with a confirmed applicant', count((t) => t.decision.applicant_status === 'confirmed_eligible')],
    ['overdue', count((t) => dueFlags(t.decision, asOf).some((f) => f.overdue))],
  ];
  const select = (label: string, key: string, options: [string, string][]) => (
    <label className="filter">{label}
      <select value={get(key)} onChange={(e) => set({ [key]: e.target.value })}>
        <option value="">Any</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );

  return (
    <>
      <div className="page-head">
        <h1>Opportunities</h1>
        <button type="button" className="primary" onClick={() => setAdding(true)}>Enter a lead</button>
      </div>
      <p className="stats">{stats.map(([label, n]) => <span key={label}><strong>{n}</strong> {label}</span>)}</p>
      <div className={`filters ${selected ? 'narrow-hide' : ''}`} role="search" aria-label="Filter opportunities">
        <label className="filter grow">Search
          <input type="search" value={get('q')} onChange={(e) => set({ q: e.target.value })} placeholder="Sponsor, theme, evidence ID" />
        </label>
        {select('Project', 'project', seed.projects.map((p) => [p.id, p.name]))}
        {select('Type', 'kind', [...new Set(tracks.map((t) => t.opportunity.kind))].sort().map((k) => [k, kindLabel(k)]))}
        {select('Route', 'route', CLASSIFICATIONS.map((c) => [c, classificationLabel[c]]))}
        {select('Suggestion', 'rec', RECOMMENDATIONS.map((r) => [r, recommendationLabel[r]]))}
        {select('Workflow', 'status', WORKFLOW_STATUSES.map((w) => [w, workflowLabel[w]]))}
        {filtering && <button type="button" onClick={() => set(Object.fromEntries(FILTERS.map((f) => [f, null])))}>Clear filters</button>}
      </div>
      <p className="sr-only" role="status">{shown.length} of {tracks.length} tracks shown</p>

      <div className={selected ? 'split' : undefined}>
        <section aria-label="Tracks" className={selected ? 'narrow-hide' : undefined}>
          {shown.length === 0 && <p className="empty">No tracks match these filters. Clear them, or enter a new lead.</p>}
          {shown.length > 0 && (selected ? (
            <ul className="track-list">
              {shown.map((t) => (
                <li key={t.opportunity.id}>
                  <a href={withParams({ sel: t.opportunity.id })} aria-current={t === selected ? 'true' : undefined}>
                    <strong>{t.opportunity.title}</strong>
                    <span>{t.opportunity.track}</span>
                    <RecommendationChip value={t.screening.effective} />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <table className="grid">
              <thead><tr>{['Track', 'Match', 'Eligibility', 'Deadline', 'Effort', 'Suggested', 'Workflow', 'Next action'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>{shown.map((t) => {
                const o = t.opportunity;
                return (
                  <tr key={o.id}>
                    <th scope="row">
                      <a href={withParams({ sel: o.id })}>{o.title}</a>
                      <span>{o.track}</span>
                      <span className="meta">{kindLabel(o.kind)}{t.isUserLead ? ' · entered by you' : ''}</span>
                      <RouteChip value={t.screening.route} />
                    </th>
                    <td data-label="Match">{kindLabel(t.screening.fit.level)}<span className="meta">{t.projects.map((p) => p.name).join(', ') || 'No project'}</span></td>
                    <td data-label="Eligibility"><EligibilityChip value={t.decision.applicant_status} /></td>
                    <td data-label="Deadline">{t.screening.deadline.label}{t.screening.deadline.state === 'expired' && <span className="meta">Passed</span>}</td>
                    <td data-label="Effort">{effortText(t)}</td>
                    <td data-label="Suggested"><RecommendationChip value={t.screening.effective} />{t.decision.recommendation_override && <span className="meta">Reviewer override</span>}</td>
                    <td data-label="Workflow">{workflowLabel[t.decision.workflow_status]}</td>
                    <td data-label="Next action" className="next">{t.decision.next_action ?? o.next_action}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          ))}
        </section>
        {selected && <TrackDetail key={selected.opportunity.id} track={selected} />}
      </div>
      {get('sel') && !selected && <p className="notice warn">That track is not in this browser. It may have been added on another device.</p>}
      {adding && <LeadDialog onClose={() => setAdding(false)} onSaved={(id) => navigate(hrefFor('opportunities', { sel: id }))} />}
    </>
  );
}
