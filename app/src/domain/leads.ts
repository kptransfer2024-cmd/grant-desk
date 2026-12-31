import { matchProjects } from './retrieval';
import type { ApplicantScope, Opportunity, Project, Source, UserLead } from './types';

/** Returns a normalized http(s) URL, or null for anything unsafe or malformed. */
export function safeUrl(input: string): string | null {
  const raw = input.trim();
  if (!/^https?:\/\//i.test(raw) || /\s/.test(raw)) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password || !/^[^.]+(\.[^.]+)+$/.test(u.hostname)) return null;
    return u.href;
  } catch {
    return null;
  }
}

/** Comparison key only: drops tracking parameters, keeps meaningful ones. */
export function canonicalUrl(input: string): string {
  const u = new URL(input);
  for (const k of [...u.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$|mc_|trk$|rcm$)/i.test(k)) u.searchParams.delete(k);
  }
  u.hash = '';
  return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}${u.search}`;
}

export const leadSourceId = (leadId: string): string => `SRC-${leadId}`;

export const leadSource = (l: UserLead): Source => ({
  id: leadSourceId(l.id), title: `${l.title} · link you entered`, url: l.url, kind: 'user_entered', published_on: null,
  checked_on: null, verification: 'unverified_pointer', canonical_group: leadSourceId(l.id), visibility: 'public',
});

const SCOPE_TEXT: Record<ApplicantScope, string> = {
  individual: 'individual', organization: 'organization', unknown: 'unknown',
};

/** Turns a typed-in lead into the common shape. Anything not entered stays unknown. */
export function leadToOpportunity(l: UserLead, projects: Project[]): Opportunity {
  const auto = l.project_ids.length ? l.project_ids : matchProjects(`${l.title} ${l.track} ${l.summary}`, projects);
  const missing = ['applicant entity', 'sponsor confirmation of the current round', 'funding overlap'];
  if (!l.deadline) missing.push('deadline');
  if (l.applicant_scope === 'unknown') missing.push('eligible applicant type');
  if (l.classification === 'unknown') missing.push('application route');
  if (l.effort === 'unknown') missing.push('application effort');
  return {
    id: l.id, title: l.title, track: l.track, kind: l.kind, source_ids: [leadSourceId(l.id)],
    classification: l.classification, applicant_type: SCOPE_TEXT[l.applicant_scope],
    application_access: 'As entered by you; not checked with the sponsor',
    deadline: l.deadline, deadline_precision: l.deadline_precision,
    eligibility: 'Funder criteria not recorded',
    fit: l.project_ids.length ? 'possible: you linked it to a project'
      : auto.length ? 'possible: keywords match a project theme' : 'unknown: no project theme matched',
    project_ids: auto, evidence_ids: [],
    effort: l.effort === 'unknown' ? 'unknown' : `${l.effort}, your estimate`,
    recommendation: null, reason: l.summary || 'No summary entered.',
    next_action: 'Open the sponsor page, then confirm the round, applicant rules and deadline.',
    missing_information: missing, questions: [],
    funding_amount_usd: null, individual_award_amount_usd: null,
    workflow_status: 'discovered', owner: null, follow_up_date: null, checked_on: null,
    visibility: 'public', decision_is_proposed: true,
  };
}

/** Facts a reviewer's checks depend on. Changing one voids those checks. */
export const factsChanged = (a: UserLead, b: UserLead): boolean =>
  (['title', 'track', 'url', 'kind', 'classification', 'applicant_scope', 'deadline', 'deadline_precision'] as const).some((k) => a[k] !== b[k]);
