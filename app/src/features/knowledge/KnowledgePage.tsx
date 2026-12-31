import { hrefFor, navigate, useRoute, withParams } from '../../app/router';
import { useStore } from '../../app/store';
import { EvidenceCard, evidenceKindLabel } from '../../components/EvidenceCard';
import { ExternalLink, SourceList } from '../../components/ui';
import { formatDate } from '../../domain/dates';
import { matchesQuery, searchEvidence } from '../../domain/retrieval';
import type { EvidenceKind } from '../../domain/types';

export function KnowledgePage() {
  const { seed, sources, tracks } = useStore();
  const { params } = useRoute();
  const get = (k: string) => params.get(k) ?? '';
  const set = (patch: Record<string, string | null>) => navigate(withParams(patch), true);
  const q = get('q');
  const project = seed.projects.find((p) => p.id === get('project'));
  const hits = searchEvidence(q, seed.evidence, seed.projects, sources).filter(({ evidence: e }) =>
    (!project || e.project_id === project.id) && (!get('kind') || e.kind === get('kind')) && (!get('reuse') || e.reuse_status === get('reuse')));
  const posts = seed.posts.filter((p) => {
    const linked = seed.evidence.filter((e) => p.evidence_ids.includes(e.id));
    return (!project || linked.some((e) => e.project_id === project.id))
      && matchesQuery(q, p.topic, p.author, p.use, ...linked.flatMap((e) => [e.title, ...e.tags]));
  });
  const filtering = ['q', 'project', 'kind', 'reuse'].some(get);

  return (
    <>
      <h1>Knowledge</h1>
      <p>Public claims about four projects, each with its source and limits.</p>
      <ul className="profiles">
        {seed.projects.map((p) => (
          <li key={p.id}>
            <button type="button" aria-pressed={project?.id === p.id} onClick={() => set({ project: project?.id === p.id ? null : p.id })}>
              <strong>{p.name}</strong><span>{seed.evidence.filter((e) => e.project_id === p.id).length} claims</span>
            </button>
          </li>
        ))}
      </ul>
      {project && (
        <section className="profile" aria-label={`${project.name} profile`}>
          <h2>{project.name}</h2>
          <p>{project.summary}</p>
          <p className="meta">Status: {project.status}. Themes: {project.themes.join(', ')}.</p>
          <p className="meta">Used in: {tracks.filter((t) => t.match.projectIds.includes(project.id)).map((t, i) => (
            <span key={t.opportunity.id}>{i > 0 && '; '}<a href={hrefFor('opportunities', { sel: t.opportunity.id })}>{t.opportunity.title}, {t.opportunity.track}</a></span>
          ))}</p>
          <SourceList ids={project.source_ids} sources={sources} />
        </section>
      )}
      <div className="filters" role="search" aria-label="Search knowledge">
        <label className="filter grow">Search claims, tags, sources and posts
          <input type="search" value={q} onChange={(e) => set({ q: e.target.value })} placeholder="Try notification, employment or RJA" />
        </label>
        <label className="filter">Kind
          <select value={get('kind')} onChange={(e) => set({ kind: e.target.value })}>
            <option value="">Any</option>
            {(Object.keys(evidenceKindLabel) as EvidenceKind[]).map((k) => <option key={k} value={k}>{evidenceKindLabel[k]}</option>)}
          </select>
        </label>
        <label className="filter">Reuse
          <select value={get('reuse')} onChange={(e) => set({ reuse: e.target.value })}>
            <option value="">Any</option><option value="citable_public">Citable</option><option value="reference">Reference only</option>
          </select>
        </label>
        {filtering && <button type="button" onClick={() => set({ q: null, project: null, kind: null, reuse: null })}>Clear filters</button>}
      </div>
      <h2>Evidence</h2>
      <p className="meta" role="status">{hits.length} of {seed.evidence.length} claims</p>
      {hits.length === 0 && <p className="empty">No claims match. Try a broader word.</p>}
      <div className="cards">
        {hits.map(({ evidence, matchedIn }) => (
          <EvidenceCard key={evidence.id} heading="h3" evidence={evidence} projects={seed.projects} sources={sources} why={matchedIn.length ? `Matched in: ${matchedIn.join(', ')}` : undefined} />
        ))}
      </div>
      <h2>Public posts</h2>
      <p className="meta">{posts.length} of {seed.posts.length} messages. The same message on two sites counts once.</p>
      {posts.length === 0 && <p className="empty">No posts match.</p>}
      <ul className="posts">
        {posts.map((p) => (
          <li key={p.id}>
            <strong>{p.topic}</strong>
            <span className="meta">{p.author} · {p.source_ids.length === 1 ? '1 version' : `${p.source_ids.length} versions of one message`} · useful for {p.use} · evidence {p.evidence_ids.join(', ')}</span>
            <ul className="source-list">
              {sources.filter((s) => p.source_ids.includes(s.id)).map((s) => (
                <li key={s.id}><ExternalLink url={s.url}>{s.title}</ExternalLink><span className="meta">{(p.variant_dates[s.id] ?? s.published_on) ? `Published ${formatDate(p.variant_dates[s.id] ?? s.published_on)}` : 'Publication date unknown'}</span></li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}
