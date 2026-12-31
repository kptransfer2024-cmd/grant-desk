import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { KeywordEvidenceRetriever, TemplateDraftGenerator } from '../adapters/contracts';
import { BrowserLocalStateRepository, STORAGE_KEY, emptyState } from '../data/localStateRepository';
import { StaticSeedCollector } from '../data/seedRepository';
import { currentAsOf, snapshotAsOf } from '../domain/dates';
import type { DraftInput } from '../domain/drafting';
import { factsChanged, leadSource, leadToOpportunity } from '../domain/leads';
import type { MatchResult } from '../domain/retrieval';
import { RECOMMENDATION_ORDER, screenOpportunity } from '../domain/screening';
import type { AsOf, DecisionState, LocalState, Seed, Source, UserLead, UserSource } from '../domain/types';
import { emptyDecision, logEvent } from '../domain/workflow';

export interface TrackView extends DraftInput {
  match: MatchResult;
  isUserLead: boolean;
}
interface Store {
  seed: Seed;
  state: LocalState;
  sources: Source[];
  tracks: TrackView[];
  asOf: AsOf;
  setDateMode: (m: AsOf['mode']) => void;
  storageWarning: string | null;
  generator: TemplateDraftGenerator;
  update: (id: string, fn: (d: DecisionState, now: Date) => DecisionState) => void;
  saveLead: (lead: UserLead) => void;
  deleteLead: (id: string) => void;
  addSource: (s: UserSource) => void;
  deleteSource: (id: string) => void;
  replaceState: (s: LocalState) => void;
  reset: () => void;
}

const Ctx = createContext<Store | null>(null);
export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('Store is not available');
  return s;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [{ seed, repo, retriever, generator, initial }] = useState(() => {
    const seed = new StaticSeedCollector().collect();
    const repo = new BrowserLocalStateRepository(seed);
    return {
      seed, repo, retriever: new KeywordEvidenceRetriever(seed.evidence, seed.projects), generator: new TemplateDraftGenerator(), initial: repo.load(),
    };
  });
  const [state, setState] = useState(initial.state);
  const [storageWarning, setWarning] = useState(initial.warning);
  const [asOf, setAsOf] = useState<AsOf>(snapshotAsOf);
  const latest = useRef(state);

  const commit = useCallback((next: LocalState) => {
    latest.current = next;
    setState(next);
    const problem = repo.save(next);
    if (problem) setWarning(problem);
  }, [repo]);

  // Two open tabs would otherwise overwrite each other's edits.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      const next = e.newValue === null ? emptyState() : repo.parse(e.newValue);
      if (next) { latest.current = next; setState(next); }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [repo]);

  // Keep "today" honest if the tab stays open across a deadline.
  const mode = asOf.mode;
  useEffect(() => {
    if (mode !== 'current') return;
    const t = window.setInterval(() => setAsOf(currentAsOf()), 60_000);
    return () => window.clearInterval(t);
  }, [mode]);

  const actions = useMemo(() => {
    const update: Store['update'] = (id, fn) => {
      const s = latest.current;
      commit({ ...s, decision_state: { ...s.decision_state, [id]: fn(s.decision_state[id] ?? emptyDecision(), new Date()) } });
    };
    return {
      update,
      saveLead: (lead: UserLead) => {
        const s = latest.current;
        const old = s.user_records.find((l) => l.id === lead.id);
        commit({ ...s, user_records: old ? s.user_records.map((l) => (l.id === lead.id ? lead : l)) : [...s.user_records, lead] });
        if (!old) update(lead.id, (d, now) => logEvent(d, 'lead', 'Lead entered by hand. The link was not opened or read by the app.', now));
        else if (factsChanged(old, lead)) {
          update(lead.id, (d, now) => logEvent({
            ...d, applicant_status: 'unverified', eligibility_source_id: null, eligibility_checked_on: null,
            round_status: 'not_checked', round_source_id: null, round_checked_on: null,
          }, 'lead', 'Lead facts changed, so earlier eligibility and round checks were cleared.', now));
        }
      },
      deleteLead: (id: string) => {
        const s = latest.current;
        const { [id]: _removed, ...rest } = s.decision_state;
        commit({ ...s, user_records: s.user_records.filter((l) => l.id !== id), decision_state: rest });
      },
      addSource: (x: UserSource) => commit({ ...latest.current, user_sources: [...latest.current.user_sources, x] }),
      deleteSource: (id: string) => commit({ ...latest.current, user_sources: latest.current.user_sources.filter((x) => x.id !== id) }),
      replaceState: commit,
      reset: () => {
        latest.current = emptyState();
        setState(latest.current);
        setWarning(repo.clear());
      },
      setDateMode: (m: AsOf['mode']) => setAsOf(m === 'snapshot' ? snapshotAsOf() : currentAsOf()),
    };
  }, [commit, repo]);

  const derived = useMemo(() => {
    const sources = [...seed.sources, ...state.user_records.map(leadSource)];
    const all = [
      ...seed.opportunities.map((o) => ({ o, isUserLead: false })),
      ...state.user_records.map((l) => ({ o: leadToOpportunity(l, seed.projects), isUserLead: true })),
    ];
    const tracks = all.map(({ o, isUserLead }): TrackView => {
      const decision = state.decision_state[o.id] ?? emptyDecision();
      const match = retriever.match(o, { projectIds: decision.selected_project_ids, evidenceIds: decision.selected_evidence_ids });
      return {
        opportunity: o, decision, isUserLead, match, asOf, sources, evidence: match.selected,
        projects: seed.projects.filter((p) => match.projectIds.includes(p.id)),
        screening: screenOpportunity(o, decision, sources.filter((s) => o.source_ids.includes(s.id)), asOf),
      };
    });
    const rank = (t: TrackView) => RECOMMENDATION_ORDER.indexOf(t.screening.effective);
    tracks.sort((a, b) => rank(a) - rank(b) || a.opportunity.id.localeCompare(b.opportunity.id));
    return { sources, tracks };
  }, [seed, state, asOf, retriever]);

  return <Ctx.Provider value={{ seed, state, asOf, storageWarning, generator, ...derived, ...actions }}>{children}</Ctx.Provider>;
}
