import type { Evidence, Opportunity, Project, Source } from './types';

const STOP = new Set(
  ('a an and are as at be by for from has have in into is it its of on or our that the their this to we will with who what which ' +
    'fund funds funding funder grant grants award awards program programs project projects application applications apply call new ' +
    'open support supports work working use used not no any all other more than about unknown').split(' '),
);

/** Light suffix folding, so "notifications" meets "notification". This is keyword matching, not semantics. */
function stem(w: string): string {
  if (w.length > 5 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
}
const words = (s: string): string[] => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(stem);
const terms = (s: string): Set<string> => new Set(words(s).filter((w) => w.length > 1 && !STOP.has(w)));

/** Every query word must start some word in the text. Empty query matches everything. */
export function matchesQuery(query: string, ...fields: string[]): boolean {
  const q = words(query);
  if (q.length === 0) return query.trim() === '';
  const text = words(fields.join(' '));
  return q.every((t) => text.some((w) => w.startsWith(t)));
}

export interface EvidenceHit {
  evidence: Evidence;
  matchedIn: string[];
}

export function searchEvidence(query: string, evidence: Evidence[], projects: Project[], sources: Source[]): EvidenceHit[] {
  const hits: EvidenceHit[] = [];
  for (const e of evidence) {
    const project = projects.find((p) => p.id === e.project_id);
    const src = sources.filter((s) => e.source_ids.includes(s.id)).map((s) => s.title).join(' ');
    const fields: [string, string][] = [
      ['title', e.title], ['claim', e.claim], ['tags', e.tags.join(' ')],
      ['project', project ? `${project.name} ${project.id}` : ''], ['source', src], ['limits', e.limitations], ['ID', e.id],
    ];
    if (matchesQuery(query, ...fields.map((f) => f[1]))) {
      const q = words(query);
      hits.push({
        evidence: e,
        matchedIn: q.length === 0 ? [] : fields.filter(([, t]) => words(t).some((w) => q.some((x) => w.startsWith(x)))).map((f) => f[0]),
      });
    }
  }
  return hits;
}

export interface MatchedEvidence {
  evidence: Evidence;
  why: string;
  origin: 'curated' | 'keyword' | 'chosen' | 'required_caveat';
}
export interface MatchResult {
  projectIds: string[];
  selected: MatchedEvidence[];
  /** Other records from the chosen projects, best keyword match first; the user may add them. */
  suggestions: MatchedEvidence[];
}

/** Claims that must never travel without a companion caveat. */
const COMPANIONS: { id: string; appliesTo: (e: Evidence) => boolean; why: string }[] = [
  { id: 'K16', appliesTo: (e) => e.project_id === 'RJA', why: 'Added automatically: RJA evidence always carries the data-quality warning.' },
  { id: 'K13a', appliesTo: (e) => e.id === 'K13b' || e.id === 'K13c', why: 'Added automatically: pre-pilot percentages always carry the small-sample note.' },
];

const opportunityText = (o: Opportunity): string => [o.title, o.track, o.fit, o.reason].join(' ');

function shared(e: Evidence, against: Set<string>): string[] {
  return [...terms([e.title, e.claim, ...e.tags].join(' '))].filter((t) => against.has(t));
}

/** Projects whose name or one of whose complete themes appears in the lead's own text. */
export function matchProjects(text: string, projects: Project[]): string[] {
  const t = new Set(words(text));
  // "research" alone says nothing about which project a lead suits.
  const contains = (phrase: string) => phrase !== 'research' && words(phrase).every((w) => t.has(w));
  return projects.filter((p) => contains(p.name) || p.themes.some(contains)).slice(0, 3).map((p) => p.id);
}

export function matchEvidence(
  o: Opportunity, choice: { projectIds: string[] | null; evidenceIds: string[] | null }, evidence: Evidence[], projects: Project[],
): MatchResult {
  const text = opportunityText(o);
  const projectIds = choice.projectIds ?? (o.project_ids.length ? o.project_ids : matchProjects(text, projects));
  const chosenProjects = projects.filter((p) => projectIds.includes(p.id));
  const against = terms([text, ...chosenProjects.flatMap((p) => p.themes)].join(' '));

  const candidates = evidence
    .filter((e) => projectIds.includes(e.project_id))
    .map((e) => ({ e, hit: shared(e, against) }))
    .sort((a, b) => Number(b.e.reuse_status === 'citable_public') - Number(a.e.reuse_status === 'citable_public')
      || b.hit.length - a.hit.length || a.e.id.localeCompare(b.e.id));
  const ranked = candidates.filter((x) => x.hit.length > 0);
  const whyShared = (hit: string[]) => `Shares terms with this lead or its projects: ${hit.slice(0, 5).join(', ')}.`;

  let selected: MatchedEvidence[];
  if (choice.evidenceIds) {
    selected = evidence.filter((e) => choice.evidenceIds!.includes(e.id)).map((e) => ({
      evidence: e, origin: o.evidence_ids.includes(e.id) ? 'curated' : 'chosen',
      why: o.evidence_ids.includes(e.id) ? 'Curated for this track in the seed data.' : 'Added by you.',
    }));
  } else if (o.evidence_ids.length) {
    // Deselecting one of the track's own projects also drops that project's curated evidence.
    const dropped = o.project_ids.filter((id) => !projectIds.includes(id));
    selected = evidence.filter((e) => o.evidence_ids.includes(e.id) && !dropped.includes(e.project_id))
      .map((e) => ({ evidence: e, origin: 'curated', why: 'Curated for this track in the seed data.' }));
  } else {
    selected = ranked.slice(0, 3).map(({ e, hit }) => ({ evidence: e, origin: 'keyword', why: whyShared(hit) }));
  }

  for (const c of COMPANIONS) {
    const record = evidence.find((e) => e.id === c.id);
    if (record && selected.some((m) => c.appliesTo(m.evidence)) && !selected.some((m) => m.evidence.id === c.id)) {
      selected.push({ evidence: record, origin: 'required_caveat', why: c.why });
    }
  }
  const taken = new Set(selected.map((s) => s.evidence.id));
  return {
    projectIds, selected,
    suggestions: candidates.filter((x) => !taken.has(x.e.id))
      .map(({ e, hit }) => ({ evidence: e, origin: 'keyword', why: hit.length ? whyShared(hit) : 'Same project, but no shared terms.' })),
  };
}
