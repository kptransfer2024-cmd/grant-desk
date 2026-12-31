import { StaticSeedCollector } from '../src/data/seedRepository';
import { snapshotAsOf } from '../src/domain/dates';
import type { DraftInput } from '../src/domain/drafting';
import { leadSource, leadToOpportunity } from '../src/domain/leads';
import { matchEvidence } from '../src/domain/retrieval';
import { screenOpportunity } from '../src/domain/screening';
import type { AsOf, DecisionState, Opportunity, Source, UserLead } from '../src/domain/types';
import { emptyDecision } from '../src/domain/workflow';

export const seed = new StaticSeedCollector().collect();
export const opp = (id: string): Opportunity => seed.opportunities.find((o) => o.id === id)!;
export const NOW = new Date('2026-12-30T20:00:00Z');

export function input(o: Opportunity, patch: Partial<DecisionState> = {}, asOf: AsOf = snapshotAsOf(), extra: Source[] = []): DraftInput {
  const decision = { ...emptyDecision(), ...patch };
  const sources = [...seed.sources, ...extra];
  const m = matchEvidence(o, { projectIds: decision.selected_project_ids, evidenceIds: decision.selected_evidence_ids }, seed.evidence, seed.projects);
  return {
    opportunity: o, decision, asOf, sources, evidence: m.selected, projects: seed.projects.filter((p) => m.projectIds.includes(p.id)),
    screening: screenOpportunity(o, decision, sources.filter((s) => o.source_ids.includes(s.id)), asOf),
  };
}
export const lead = (p: Partial<UserLead> = {}): UserLead => ({
  id: 'U-test-0001', title: 'Example Foundation', track: 'Spring 2027', url: 'https://example.org/call', kind: 'grant', classification: 'open',
  applicant_scope: 'organization', deadline: '2027-03-01', deadline_precision: 'date_only', effort: 'medium', summary: '', project_ids: [],
  created_at: NOW.toISOString(), updated_at: NOW.toISOString(), ...p,
});
export const leadInput = (p: Partial<UserLead> = {}, d: Partial<DecisionState> = {}, asOf?: AsOf) => {
  const l = lead(p);
  return input(leadToOpportunity(l, seed.projects), d, asOf, [leadSource(l)]);
};
export const eligible: Partial<DecisionState> = {
  applicant_entity: 'Example Nonprofit', applicant_status: 'confirmed_eligible', eligibility_reason: 'Meets the notice', eligibility_source_id: 'SRC-U-test-0001',
  eligibility_checked_on: '2026-12-30',
};
export const roundOk: Partial<DecisionState> = { round_status: 'confirmed_current', round_source_id: 'SRC-U-test-0001', round_checked_on: '2026-12-30' };
