/** Named domain types. Seed facts are read-only; everything a person decides lives in DecisionState. */

export const CLASSIFICATIONS = [
  'open', 'invitation_or_contact', 'interest_form', 'funder_signal', 'closed_round', 'monitor', 'unknown',
] as const;
export type Classification = (typeof CLASSIFICATIONS)[number];

export const DEADLINE_PRECISIONS = ['date_only', 'timestamp', 'unknown'] as const;
export type DeadlinePrecision = (typeof DEADLINE_PRECISIONS)[number];

export const RECOMMENDATIONS = [
  'prepare', 'verify', 'explore_contact', 'research', 'monitor', 'hold', 'skip',
] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];
/** The seed also uses verify_individual, an analyst label for "verify, for an individual applicant". */
export type SeedRecommendation = Recommendation | 'verify_individual';

export const ELIGIBILITY_STATUSES = [
  'unverified', 'confirmed_eligible', 'confirmed_ineligible', 'conflicting',
] as const;
export type EligibilityStatus = (typeof ELIGIBILITY_STATUSES)[number];

export const FIT_LEVELS = ['strong', 'possible', 'weak', 'unknown'] as const;
export type FitLevel = (typeof FIT_LEVELS)[number];

export const EFFORT_LEVELS = ['low', 'medium', 'high', 'unknown'] as const;
export type EffortLevel = (typeof EFFORT_LEVELS)[number];

export const WORKFLOW_STATUSES = [
  'discovered', 'verifying', 'qualified', 'consultation_requested', 'consultation_complete', 'drafting',
  'awaiting_review', 'changes_requested', 'approved_for_preparation', 'on_hold', 'declined',
  'ready_for_manual_submission', 'submitted_manually', 'follow_up', 'outcome_recorded',
] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

export const ROUND_STATUSES = ['not_checked', 'confirmed_current', 'confirmed_closed'] as const;
export type RoundStatus = (typeof ROUND_STATUSES)[number];

export const DRAFT_TYPES = [
  'intro', 'host_brief', 'grant_outline', 'fellowship_checklist', 'verification_memo', 'monitoring_memo',
] as const;
export type DraftType = (typeof DRAFT_TYPES)[number];

export const FACULTY_DECISIONS = ['pursue', 'hold', 'decline'] as const;
export type FacultyDecision = (typeof FACULTY_DECISIONS)[number];

export const REVIEW_DECISIONS = ['hold', 'request_changes', 'approve_preparation'] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export const APPLICANT_SCOPES = ['individual', 'organization', 'unknown'] as const;
export type ApplicantScope = (typeof APPLICANT_SCOPES)[number];

export const LEAD_KINDS = [
  'grant', 'fellowship', 'host_interest', 'award_announcement', 'funder_signal', 'nonfinancial_support', 'unknown',
] as const;

export type Verification = 'verified_public' | 'unverified_pointer';

export interface Source {
  id: string;
  title: string;
  url: string;
  kind: string;
  published_on: string | null;
  checked_on: string | null;
  verification: Verification;
  canonical_group: string;
  visibility: 'public';
}

export interface Project {
  id: string;
  name: string;
  status: string;
  themes: string[];
  summary: string;
  source_ids: string[];
}

export type EvidenceKind = 'finding' | 'pilot' | 'planned' | 'communication' | 'external_example';

export interface Evidence {
  id: string;
  project_id: string;
  title: string;
  claim: string;
  limitations: string;
  source_ids: string[];
  tags: string[];
  kind: EvidenceKind;
  visibility: 'public';
  verification: Verification;
  reuse_status: 'citable_public' | 'reference';
  checked_on: string;
}

export interface Opportunity {
  id: string;
  title: string;
  track: string;
  kind: string;
  source_ids: string[];
  classification: Classification;
  applicant_type: string;
  application_access: string;
  deadline: string | null;
  deadline_precision: DeadlinePrecision;
  /** Funder criteria as described by the source. Never a statement about our applicant. */
  eligibility: string;
  fit: string;
  project_ids: string[];
  evidence_ids: string[];
  effort: string;
  recommendation: SeedRecommendation | null;
  reason: string;
  next_action: string;
  missing_information: string[];
  questions: string[];
  funding_amount_usd: number | null;
  individual_award_amount_usd: number | null;
  workflow_status: WorkflowStatus;
  owner: string | null;
  follow_up_date: string | null;
  checked_on: string | null;
  visibility: 'public';
  decision_is_proposed: boolean;
  program_commitment?: { amount_usd: number; scope: string; source_id: string };
  previous_round_awards?: { amount_usd: number; number_of_projects: number; source_id: string };
  historical_full_proposal_due?: string;
  sample_internal_intro?: string;
}

export interface Post {
  id: string;
  canonical_group: string;
  topic: string;
  author: string;
  source_ids: string[];
  published_on: string | null;
  variant_dates: Record<string, string | null>;
  evidence_ids: string[];
  status: string;
  use: string;
}

export interface WatchItem {
  id: string;
  name: string;
  source_ids: string[];
  method: string;
  cadence: string;
  purpose: string;
  implemented: boolean;
}

export interface Seed {
  opportunities: Opportunity[];
  evidence: Evidence[];
  projects: Project[];
  sources: Source[];
  posts: Post[];
  watchlist: WatchItem[];
}

/** A lead typed in by the user. Stored separately from the seed, in this browser only. */
export interface UserLead {
  id: string;
  title: string;
  track: string;
  url: string;
  kind: (typeof LEAD_KINDS)[number];
  classification: Classification;
  applicant_scope: ApplicantScope;
  deadline: string | null;
  deadline_precision: DeadlinePrecision;
  effort: EffortLevel;
  summary: string;
  project_ids: string[];
  created_at: string;
  updated_at: string;
}

/** A source someone wants checked. A request, never a claim that the page was read. */
export interface UserSource {
  id: string;
  title: string;
  url: string;
  note: string;
  added_at: string;
}

export interface Question {
  id: string;
  prompt: string;
  answer: string;
  requires_followup: boolean;
}

export interface DraftVersion {
  version: number;
  type: DraftType;
  text: string;
  saved_at: string;
}

export interface Draft {
  type: DraftType;
  text: string;
  evidence_ids: string[];
  missing_fields: string[];
  version: number;
  updated_at: string;
  is_template: boolean;
  /** Snapshot of the inputs used, so the UI can say when a draft is out of date. */
  inputs_key: string;
  history: DraftVersion[];
}

export const REVIEW_CHECKS = [
  { id: 'sources', label: 'Every factual statement has a source and keeps its limits' },
  { id: 'requirements', label: 'Current round and applicant eligibility checked with the sponsor' },
  { id: 'scope', label: 'Scope describes work the team actually intends to do' },
  { id: 'partner', label: 'Named partners have agreed to be named' },
  { id: 'overlap', label: 'No overlap with existing or pending funding' },
  { id: 'budget', label: 'Budget is confirmed, or clearly left open' },
  { id: 'open_items', label: 'Open items and bracketed placeholders are resolved or listed' },
] as const;
export type ReviewCheckId = (typeof REVIEW_CHECKS)[number]['id'];

export interface TrackerEvent {
  at: string;
  type: string;
  note: string;
}

export interface DecisionState {
  applicant_entity: string;
  applicant_status: EligibilityStatus;
  eligibility_reason: string;
  eligibility_source_id: string | null;
  eligibility_checked_on: string | null;
  round_status: RoundStatus;
  round_source_id: string | null;
  round_checked_on: string | null;
  selected_project_ids: string[] | null;
  selected_evidence_ids: string[] | null;
  fit_override: FitLevel | null;
  fit_reason: string;
  effort_override: EffortLevel | null;
  effort_reason: string;
  recommendation_override: Recommendation | null;
  override_reason: string;
  resolved_missing: string[];
  workflow_status: WorkflowStatus;
  owner: string;
  next_action: string | null;
  internal_deadline: string | null;
  follow_up_date: string | null;
  notes: string;
  consultation: {
    requested_at: string | null;
    meeting_date: string | null;
    questions: Question[] | null;
    reviewer_label: string;
    faculty_decision: FacultyDecision | null;
    decision_date: string | null;
    decision_note: string;
  };
  draft: Draft | null;
  review: {
    checked: ReviewCheckId[];
    decision: ReviewDecision | null;
    reviewer_label: string;
    reviewed_at: string | null;
    comments: string;
    missing_items: string[];
  };
  /** Manually entered demo milestone. The app has no way to transmit anything. */
  submission: { recorded_on: string; reference: string; outcome: string } | null;
  events: TrackerEvent[];
}

export interface LocalState {
  user_records: UserLead[];
  user_sources: UserSource[];
  decision_state: Record<string, DecisionState>;
}

export interface AsOf {
  mode: 'snapshot' | 'current';
  /** Calendar date used for date-only comparisons. */
  date: string;
  /** Exact moment used for timestamp comparisons. */
  instant: Date;
}
