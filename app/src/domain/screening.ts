import { STALE_AFTER_DAYS, daysBetween, deadlineStatus, formatDate, type DeadlineStatus } from './dates';
import { classificationLabel } from './labels';
import type {
  ApplicantScope, AsOf, Classification, DecisionState, EffortLevel, FitLevel, Opportunity, Recommendation, Source,
} from './types';

export interface ScreenStep {
  name: 'Date and route' | 'Applicant' | 'Relevance';
  result: string;
  detail: string;
}
export interface Screening {
  /** Classification after dates and reviewer checks are applied. */
  route: Classification;
  deadline: DeadlineStatus;
  scope: ApplicantScope;
  fit: { level: FitLevel; reason: string; byReviewer: boolean };
  effort: { level: EffortLevel | 'not_applicable'; reason: string; byReviewer: boolean };
  /** What the rules suggest. */
  suggested: Recommendation;
  /** The reviewer's override when present, otherwise the suggestion. */
  effective: Recommendation;
  why: string;
  steps: ScreenStep[];
  conflicts: string[];
  staleWarning: string | null;
}

export function applicantScope(o: Pick<Opportunity, 'applicant_type'>): ApplicantScope {
  if (/individual/i.test(o.applicant_type)) return 'individual';
  if (/^unknown|to confirm/i.test(o.applicant_type)) return 'unknown';
  return 'organization';
}

export function fitLevel(text: string): FitLevel {
  if (/^weak/i.test(text)) return 'weak';
  if (/potential|promising|possible/i.test(text)) return 'possible';
  if (/^strong/i.test(text)) return 'strong';
  return 'unknown';
}

export function effortLevel(text: string): EffortLevel | 'not_applicable' {
  if (/^expired/i.test(text)) return 'not_applicable';
  return (/\b(low|medium|high|unknown)\b/i.exec(text)?.[1]?.toLowerCase() as EffortLevel | undefined) ?? 'unknown';
}

/**
 * Deterministic screening. Order matters: date and route, then applicant, then relevance.
 * Fit never upgrades eligibility, and an override changes the recommendation but never the facts.
 */
export function screenOpportunity(o: Opportunity, d: DecisionState, sources: Source[], asOf: AsOf): Screening {
  const deadline = deadlineStatus(o.deadline, o.deadline_precision, asOf);
  const scope = applicantScope(o);
  const conflicts: string[] = [];

  const roundConfirmed = d.round_status === 'confirmed_current';
  const expired = deadline.state === 'expired';
  const closed = o.classification === 'closed_round' || expired || d.round_status === 'confirmed_closed';
  const route: Classification = closed ? 'closed_round' : o.classification;

  if (expired && o.classification !== 'closed_round') {
    conflicts.push(`Listed as "${classificationLabel[o.classification]}", but the dated deadline has passed. The date wins.`);
  }
  if (closed && roundConfirmed) {
    conflicts.push('A reviewer marked this round current, but the record shows it closed. Check the sponsor notice.');
  }
  if (o.classification === 'closed_round' && (deadline.state === 'upcoming' || deadline.state === 'due_today')) {
    conflicts.push('Listed as closed, but the recorded deadline has not passed. Check the sponsor notice.');
  }
  if (d.applicant_status === 'conflicting') conflicts.push('Eligibility information conflicts. Resolve it with the sponsor.');

  // A public source counts as checked when the seed verified it or a reviewer confirmed the round.
  const routeVerified = roundConfirmed || sources.some((s) => s.verification === 'verified_public');

  const fit = d.fit_override
    ? { level: d.fit_override, reason: d.fit_reason, byReviewer: true }
    : { level: fitLevel(o.fit), reason: o.fit, byReviewer: false };
  const effort = d.effort_override
    ? { level: d.effort_override, reason: d.effort_reason, byReviewer: true }
    : { level: closed ? ('not_applicable' as const) : effortLevel(o.effort), reason: o.effort, byReviewer: false };

  const [suggested, why] = decide();

  function decide(): [Recommendation, string] {
    if (d.applicant_status === 'confirmed_ineligible') {
      return ['skip', 'A reviewer confirmed the applicant is ineligible, so good fit does not matter here.'];
    }
    if (closed) return ['monitor', 'This round is closed. Watch for a new one; do not draft against the old call.'];
    if (route === 'funder_signal' || o.kind === 'award_announcement') {
      return ['research', 'This tells us about funder priorities. It is not a call for applications.'];
    }
    if (route === 'monitor') return ['monitor', 'No standalone public application route has been established.'];
    if (d.applicant_status === 'conflicting') return ['verify', 'Eligibility information conflicts and must be resolved first.'];
    if (!routeVerified) return ['verify', 'Nobody has checked this lead against the sponsor page yet.'];
    if (route === 'interest_form') {
      return ['explore_contact', 'The sponsor accepts expressions of interest. That is an introduction, not an open application.'];
    }
    if (route === 'invitation_or_contact') {
      return ['explore_contact', 'Access is mostly by invitation or introduction. No open call is confirmed.'];
    }
    if (route === 'unknown') return ['verify', 'The application route is unknown.'];
    if (deadline.state === 'unknown') return ['verify', 'Listed as open, but no deadline has been established.'];
    if (d.applicant_status !== 'confirmed_eligible') {
      return ['verify', scope === 'individual'
        ? 'The call is open to individuals, and no specific candidate has been confirmed eligible.'
        : 'The call is open, but no applicant entity has been confirmed eligible.'];
    }
    if (fit.level === 'weak') return ['hold', 'Open and eligible, but the fit is weak.'];
    if (fit.level === 'unknown') return ['verify', 'Open and eligible, but relevance has not been assessed.'];
    return ['prepare', 'Open round, confirmed applicant and relevant work. Ready for internal preparation only.'];
  }

  const latestCheck = [d.round_checked_on, o.checked_on].filter((x): x is string => !!x).sort().at(-1) ?? null;
  const staleWarning =
    asOf.mode === 'current' && latestCheck && daysBetween(latestCheck, asOf.date) > STALE_AFTER_DAYS
      ? `Sponsor information was last checked ${formatDate(latestCheck)}. Re-verify it before acting.`
      : null;

  const applicantResult = {
    unverified: 'Not confirmed',
    confirmed_eligible: 'Confirmed eligible',
    confirmed_ineligible: 'Confirmed ineligible',
    conflicting: 'Conflicting',
  }[d.applicant_status];

  return {
    route, deadline, scope, fit, effort, suggested,
    effective: d.recommendation_override ?? suggested,
    why, conflicts, staleWarning,
    steps: [
      { name: 'Date and route', result: classificationLabel[route], detail: `${o.application_access}. Deadline: ${deadline.label}.` },
      {
        name: 'Applicant', result: applicantResult,
        detail: `Funder accepts: ${o.applicant_type}. Our applicant: ${d.applicant_entity || 'not named'}.`,
      },
      { name: 'Relevance', result: `${fit.level} fit`, detail: fit.reason || 'No reason recorded.' },
    ],
  };
}

/** Suggestions worth acting on now, in display order. */
export const RECOMMENDATION_ORDER: Recommendation[] = ['prepare', 'verify', 'explore_contact', 'research', 'monitor', 'hold', 'skip'];
