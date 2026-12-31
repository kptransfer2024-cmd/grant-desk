import type {
  Classification, DraftType, EligibilityStatus, FacultyDecision, Recommendation, ReviewDecision, RoundStatus, WorkflowStatus,
} from './types';

export const classificationLabel: Record<Classification, string> = {
  open: 'Open call',
  invitation_or_contact: 'Invitation or contact',
  interest_form: 'Interest form',
  funder_signal: 'Funder signal, not a call',
  closed_round: 'Closed round',
  monitor: 'No open route yet',
  unknown: 'Route unknown',
};
export const recommendationLabel: Record<Recommendation, string> = {
  prepare: 'Prepare',
  verify: 'Verify first',
  explore_contact: 'Explore contact',
  research: 'Research',
  monitor: 'Monitor',
  hold: 'Hold',
  skip: 'Skip',
};
export const eligibilityLabel: Record<EligibilityStatus, string> = {
  unverified: 'Unverified',
  confirmed_eligible: 'Confirmed eligible',
  confirmed_ineligible: 'Confirmed ineligible',
  conflicting: 'Conflicting information',
};
export const roundLabel: Record<RoundStatus, string> = {
  not_checked: 'Not checked by a reviewer',
  confirmed_current: 'Reviewer confirmed current',
  confirmed_closed: 'Reviewer confirmed closed',
};
export const workflowLabel: Record<WorkflowStatus, string> = {
  discovered: 'Discovered',
  verifying: 'Verifying',
  qualified: 'Qualified',
  consultation_requested: 'Consultation requested',
  consultation_complete: 'Consultation complete',
  drafting: 'Drafting',
  awaiting_review: 'Awaiting review',
  changes_requested: 'Changes requested',
  approved_for_preparation: 'Approved for preparation',
  on_hold: 'On hold',
  declined: 'Declined',
  ready_for_manual_submission: 'Ready for manual submission',
  submitted_manually: 'Submission recorded (demo)',
  follow_up: 'Follow-up',
  outcome_recorded: 'Outcome recorded',
};
export const draftTypeLabel: Record<DraftType, string> = {
  intro: 'Internal introduction brief',
  host_brief: 'Host-interest brief',
  grant_outline: 'Grant proposal outline',
  fellowship_checklist: 'Fellowship requirements checklist',
  verification_memo: 'Verification memo',
  monitoring_memo: 'Monitoring memo',
};
export const facultyDecisionLabel: Record<FacultyDecision, string> = { pursue: 'Pursue', hold: 'Hold', decline: 'Decline' };
export const reviewDecisionLabel: Record<ReviewDecision, string> = {
  hold: 'Hold',
  request_changes: 'Request changes',
  approve_preparation: 'Approve internal preparation',
};
export const kindLabel = (kind: string): string => {
  const s = kind.replaceAll('_', ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const usd = (n: number): string => `$${n.toLocaleString('en-US')}`;
