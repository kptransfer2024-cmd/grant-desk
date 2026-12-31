import { daysBetween } from './dates';
import { facultyDecisionLabel, reviewDecisionLabel, workflowLabel } from './labels';
import type { Screening } from './screening';
import {
  REVIEW_CHECKS, type AsOf, type DecisionState, type FacultyDecision, type Opportunity, type Question, type ReviewDecision, type WorkflowStatus,
} from './types';

export const emptyDecision = (): DecisionState => ({
  applicant_entity: '', applicant_status: 'unverified', eligibility_reason: '', eligibility_source_id: null, eligibility_checked_on: null,
  round_status: 'not_checked', round_source_id: null, round_checked_on: null,
  selected_project_ids: null, selected_evidence_ids: null,
  fit_override: null, fit_reason: '', effort_override: null, effort_reason: '',
  recommendation_override: null, override_reason: '', resolved_missing: [],
  workflow_status: 'discovered', owner: '', next_action: null, internal_deadline: null, follow_up_date: null, notes: '',
  consultation: { requested_at: null, meeting_date: null, questions: null, reviewer_label: '', faculty_decision: null, decision_date: null, decision_note: '' },
  draft: null,
  review: { checked: [], decision: null, reviewer_label: '', reviewed_at: null, comments: '', missing_items: [] },
  submission: null,
  events: [],
});

const STOPS: WorkflowStatus[] = ['on_hold', 'declined'];
/** Moves a person can make by hand. Consultation, review and submission have their own forms. */
export const TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> = {
  discovered: ['verifying', ...STOPS],
  verifying: ['qualified', ...STOPS],
  qualified: ['drafting', ...STOPS],
  consultation_requested: ['verifying', ...STOPS],
  consultation_complete: ['drafting', ...STOPS],
  drafting: ['awaiting_review', ...STOPS],
  awaiting_review: ['drafting', ...STOPS],
  changes_requested: ['drafting', ...STOPS],
  approved_for_preparation: ['ready_for_manual_submission', 'follow_up', 'drafting', ...STOPS],
  ready_for_manual_submission: ['drafting', ...STOPS],
  submitted_manually: ['follow_up', 'outcome_recorded'],
  follow_up: ['outcome_recorded', ...STOPS],
  outcome_recorded: ['follow_up'],
  on_hold: ['verifying', 'drafting', 'declined'],
  declined: ['verifying'],
};

/** An approval covers the text that was reviewed, not later edits. */
export const reviewIsStale = (d: DecisionState): boolean =>
  !!d.review.reviewed_at && !!d.draft && Date.parse(d.draft.updated_at) > Date.parse(d.review.reviewed_at);

function readinessBlock(d: DecisionState, s: Screening): string | null {
  if (s.route !== 'open') return 'There is no confirmed open application route for this track.';
  if (d.applicant_status !== 'confirmed_eligible') return 'Confirm the applicant is eligible first (Brief tab).';
  if (d.review.decision !== 'approve_preparation') return 'Internal preparation has not been approved.';
  if (reviewIsStale(d)) return 'The draft changed after it was approved. Review it again.';
  return null;
}

/** Why a move is blocked, or null when it is allowed. */
export function transitionBlock(d: DecisionState, s: Screening, to: WorkflowStatus): string | null {
  if (!TRANSITIONS[d.workflow_status].includes(to)) return `Cannot move from ${workflowLabel[d.workflow_status]} to ${workflowLabel[to]}.`;
  if (to === 'qualified' && d.applicant_status !== 'confirmed_eligible') return 'Confirm the applicant is eligible first (Brief tab).';
  if (to === 'awaiting_review' && !d.draft) return 'Generate a draft first.';
  if (to === 'ready_for_manual_submission') return readinessBlock(d, s);
  return null;
}

export function logEvent(d: DecisionState, type: string, note: string, at: Date): DecisionState {
  return { ...d, events: [...d.events, { at: at.toISOString(), type, note }] };
}

export function moveTo(d: DecisionState, s: Screening, to: WorkflowStatus, at: Date): DecisionState {
  const block = transitionBlock(d, s, to);
  if (block) throw new Error(block);
  return logEvent({ ...d, workflow_status: to }, 'status', `${workflowLabel[d.workflow_status]} → ${workflowLabel[to]}`, at);
}

const BEFORE_REVIEW: WorkflowStatus[] = [
  'discovered', 'verifying', 'qualified', 'consultation_requested', 'consultation_complete', 'drafting', 'changes_requested', 'on_hold',
];
export const canRequestConsultation = (d: DecisionState): boolean => BEFORE_REVIEW.includes(d.workflow_status);
export const canRecordConsultation = (d: DecisionState): boolean => BEFORE_REVIEW.includes(d.workflow_status) || d.workflow_status === 'declined';

export function requestConsultation(d: DecisionState, at: Date): DecisionState {
  if (!canRequestConsultation(d)) throw new Error('This track is past the consultation stage.');
  return logEvent(
    { ...d, workflow_status: 'consultation_requested', consultation: { ...d.consultation, requested_at: at.toISOString() } },
    'consultation', 'Five-minute consultation marked as requested. No message was sent.', at,
  );
}

export function recordFacultyDecision(d: DecisionState, decision: FacultyDecision, at: Date): DecisionState {
  if (!canRecordConsultation(d)) throw new Error('This track is past the consultation stage.');
  const status: WorkflowStatus = decision === 'pursue' ? 'consultation_complete' : decision === 'hold' ? 'on_hold' : 'declined';
  const who = d.consultation.reviewer_label.trim();
  return logEvent(
    { ...d, workflow_status: status, consultation: { ...d.consultation, faculty_decision: decision, decision_date: at.toISOString() } },
    'consultation', `Decision recorded: ${facultyDecisionLabel[decision]}${who ? ` (${who})` : ''}`, at,
  );
}

const REVIEWABLE: WorkflowStatus[] = [
  'discovered', 'verifying', 'qualified', 'consultation_requested', 'consultation_complete', 'drafting', 'awaiting_review',
  'changes_requested', 'approved_for_preparation', 'on_hold',
];

export function reviewBlock(d: DecisionState, s: Screening, decision: ReviewDecision): string | null {
  if (!d.draft) return 'Generate a draft before reviewing.';
  if (!REVIEWABLE.includes(d.workflow_status)) return `A review cannot be recorded while the status is ${workflowLabel[d.workflow_status]}.`;
  if (decision !== 'approve_preparation') return null;
  if (s.route === 'closed_round') return 'This round is closed, so there is nothing to approve. Hold it or keep monitoring.';
  if (d.applicant_status === 'confirmed_ineligible') return 'The applicant is confirmed ineligible.';
  if (d.draft.type === 'monitoring_memo' || d.draft.type === 'verification_memo') return 'A memo is not application preparation. Resolve the open facts and generate the right draft first.';
  if (d.review.checked.length < REVIEW_CHECKS.length && !d.review.comments.trim()) {
    return 'Some checks are incomplete. Add a comment saying how they will be resolved.';
  }
  return null;
}

/** Approval here means "keep preparing internally". It never means submitted. */
export function recordReview(d: DecisionState, s: Screening, decision: ReviewDecision, at: Date): DecisionState {
  const block = reviewBlock(d, s, decision);
  if (block) throw new Error(block);
  const missing = REVIEW_CHECKS.filter((c) => !d.review.checked.includes(c.id)).map((c) => c.label);
  const status: WorkflowStatus =
    decision === 'hold' ? 'on_hold' : decision === 'request_changes' ? 'changes_requested' : 'approved_for_preparation';
  return logEvent(
    { ...d, workflow_status: status, review: { ...d.review, decision, reviewed_at: at.toISOString(), missing_items: missing } },
    'review', `${reviewDecisionLabel[decision]}; ${missing.length} check${missing.length === 1 ? '' : 's'} still open`, at,
  );
}

export function recordDemoSubmission(d: DecisionState, s: Screening, date: string, reference: string, at: Date): DecisionState {
  if (d.workflow_status !== 'ready_for_manual_submission') throw new Error('Only a track that is ready for manual submission can record one.');
  const block = readinessBlock(d, s);
  if (block) throw new Error(block);
  return logEvent(
    { ...d, workflow_status: 'submitted_manually', submission: { recorded_on: date, reference, outcome: '' } },
    'submission', 'Demo record of a manual submission. Grant Desk sent nothing.', at,
  );
}

export interface DueFlag {
  label: 'Internal due' | 'Follow-up';
  date: string;
  days: number;
  overdue: boolean;
}
const FINISHED: WorkflowStatus[] = ['declined', 'outcome_recorded'];
export function dueFlags(d: DecisionState, asOf: AsOf): DueFlag[] {
  if (FINISHED.includes(d.workflow_status)) return [];
  const rows: [DueFlag['label'], string | null][] = [['Internal due', d.internal_deadline], ['Follow-up', d.follow_up_date]];
  return rows.flatMap(([label, date]) => {
    if (!date) return [];
    const days = daysBetween(asOf.date, date);
    return [{ label, date, days, overdue: days < 0 }];
  });
}

export type Assessment = Pick<DecisionState,
  'applicant_entity' | 'applicant_status' | 'eligibility_reason' | 'eligibility_source_id' | 'eligibility_checked_on' |
  'round_status' | 'round_source_id' | 'round_checked_on'>;

/** A confirmation is only worth recording with who, why, where and when. */
export function assessmentErrors(a: Assessment, today: string): string[] {
  const out: string[] = [];
  if (a.applicant_status === 'confirmed_eligible' || a.applicant_status === 'confirmed_ineligible') {
    if (!a.applicant_entity.trim()) out.push('Name the exact applicant before confirming eligibility.');
    if (!a.eligibility_reason.trim()) out.push('Say why the applicant is eligible or ineligible.');
    if (!a.eligibility_source_id) out.push('Choose the source used to check eligibility.');
    if (!a.eligibility_checked_on) out.push('Enter the date eligibility was checked.');
  }
  if (a.round_status !== 'not_checked') {
    if (!a.round_source_id) out.push('Choose the source used to check the round.');
    if (!a.round_checked_on) out.push('Enter the date the round was checked.');
  }
  if ([a.eligibility_checked_on, a.round_checked_on].some((x) => x && x > today)) out.push('A check date cannot be in the future.');
  return out;
}

const CLOSED_QUESTIONS = [
  'Is this funder worth monitoring for a future round?',
  'Which project would be the most relevant if a new round opens?',
  'Is there an appropriate applicant organization for that work?',
];

/** Seeded questions when they still apply; otherwise a fixed template built from what is missing. */
export function defaultQuestions(o: Opportunity, s: Screening): Question[] {
  let prompts: string[];
  if (s.route === 'closed_round') prompts = o.classification === 'closed_round' && o.questions.length ? o.questions : CLOSED_QUESTIONS;
  else if (o.questions.length) prompts = o.questions;
  else {
    prompts = [
      s.scope === 'individual'
        ? 'Is there a specific, consenting candidate, and do they meet the stated requirements?'
        : 'Which applicant and partner can we name, and has either agreed?',
      'What precise new work would this pay for?',
      'What existing or pending funding could overlap with it?',
    ];
    if (s.route === 'unknown' || s.route === 'funder_signal') prompts[1] = 'Is there a real application route, and who could confirm it?';
  }
  return prompts.slice(0, 3).map((prompt, i) => ({ id: `Q${i + 1}`, prompt, answer: '', requires_followup: false }));
}
