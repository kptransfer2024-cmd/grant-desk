import { z } from 'zod';
import { isIsoDate, isIsoTimestamp } from '../domain/dates';
import { safeUrl } from '../domain/leads';
import {
  APPLICANT_SCOPES, CLASSIFICATIONS, DEADLINE_PRECISIONS, DRAFT_TYPES, EFFORT_LEVELS, ELIGIBILITY_STATUSES, FACULTY_DECISIONS, FIT_LEVELS,
  LEAD_KINDS, RECOMMENDATIONS, REVIEW_CHECKS, REVIEW_DECISIONS, ROUND_STATUSES, WORKFLOW_STATUSES,
  type LocalState, type ReviewCheckId, type Seed, type UserLead,
} from '../domain/types';

export const SCHEMA_VERSION = 1;
export const APP_VERSION = '0.1.0';

const id = z.string().min(1).max(80);
const date = z.string().refine(isIsoDate, 'must be a real date (YYYY-MM-DD)');
const at = z.string().refine(isIsoTimestamp, 'must be an ISO timestamp with a timezone');
const url = z.string().max(2000).refine((s) => safeUrl(s) !== null, 'must be a plain http(s) link');
const text = z.string().max(20_000);
const verification = z.enum(['verified_public', 'unverified_pointer']);
const pub = z.literal('public');
const usd = z.number().positive();

const deadlineRule = (o: { deadline: string | null; deadline_precision: string }, ctx: z.RefinementCtx) => {
  const { deadline: d, deadline_precision: p } = o;
  const ok = p === 'unknown' ? d === null : d !== null && (p === 'date_only' ? isIsoDate(d) : isIsoTimestamp(d));
  if (!ok) ctx.addIssue({ code: 'custom', path: ['deadline'], message: `does not agree with precision "${p}"` });
};

/* ---------- Seed (read-only facts) ---------- */

const seedSchema = z.object({
  sources: z.array(z.strictObject({
    id, title: z.string().min(1), url, kind: z.string(), published_on: date.nullable(), checked_on: date.nullable(),
    verification, canonical_group: id, visibility: pub,
  })),
  projects: z.array(z.strictObject({
    id, name: z.string().min(1), status: z.string(), themes: z.array(z.string()), summary: z.string(), source_ids: z.array(id).min(1),
  })),
  evidence: z.array(z.strictObject({
    id, project_id: id, title: z.string().min(1), claim: z.string().min(1), limitations: z.string().min(1), source_ids: z.array(id).min(1),
    tags: z.array(z.string()), kind: z.enum(['finding', 'pilot', 'planned', 'communication', 'external_example']), visibility: pub,
    verification, reuse_status: z.enum(['citable_public', 'reference']), checked_on: date,
  })),
  opportunities: z.array(z.strictObject({
    id, title: z.string().min(1), track: z.string().min(1), kind: z.string(), source_ids: z.array(id).min(1),
    classification: z.enum(CLASSIFICATIONS), applicant_type: z.string(), application_access: z.string(),
    deadline: z.string().nullable(), deadline_precision: z.enum(DEADLINE_PRECISIONS), eligibility: z.string(), fit: z.string(),
    project_ids: z.array(id), evidence_ids: z.array(id), effort: z.string(),
    recommendation: z.enum([...RECOMMENDATIONS, 'verify_individual']), next_action: z.string(),
    missing_information: z.array(z.string()), questions: z.array(z.string()), reason: z.string(),
    funding_amount_usd: usd.nullable(), individual_award_amount_usd: usd.nullable(), workflow_status: z.enum(WORKFLOW_STATUSES),
    owner: z.string().nullable(), follow_up_date: date.nullable(), checked_on: date, visibility: pub, decision_is_proposed: z.literal(true),
    program_commitment: z.strictObject({ amount_usd: usd, scope: z.string().min(1), source_id: id }).optional(),
    previous_round_awards: z.strictObject({ amount_usd: usd, number_of_projects: z.number().int().positive(), source_id: id }).optional(),
    historical_full_proposal_due: date.optional(), sample_internal_intro: z.string().optional(),
  }).superRefine(deadlineRule)),
  posts: z.array(z.strictObject({
    id, canonical_group: id, topic: z.string(), author: z.string(), source_ids: z.array(id).min(1), published_on: date.nullable(),
    variant_dates: z.record(id, date.nullable()), evidence_ids: z.array(id), status: z.string(), use: z.string(),
  })),
  watchlist: z.array(z.strictObject({
    id, name: z.string(), source_ids: z.array(id).min(1), method: z.string(), cadence: z.string(), purpose: z.string(), implemented: z.boolean(),
  })),
});

const issueText = (e: z.ZodError): string[] => e.issues.map((i) => `${i.path.join('.') || 'file'}: ${i.message}`);

function duplicates(ids: string[]): string[] {
  return [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
}

export function seedReferenceIssues(seed: Seed): string[] {
  const out: string[] = [];
  const has = {
    source: new Set(seed.sources.map((s) => s.id)), evidence: new Set(seed.evidence.map((s) => s.id)), project: new Set(seed.projects.map((s) => s.id)),
  };
  const check = (owner: string, kind: keyof typeof has, ids: string[]) =>
    ids.filter((x) => !has[kind].has(x)).forEach((x) => out.push(`${owner}: unknown ${kind} "${x}"`));
  for (const [name, rows] of Object.entries(seed) as [string, { id: string }[]][]) {
    duplicates(rows.map((r) => r.id)).forEach((x) => out.push(`${name}: duplicate ID "${x}"`));
  }
  duplicates(seed.posts.map((p) => p.canonical_group)).forEach((x) => out.push(`posts: duplicate group "${x}"`));
  seed.projects.forEach((p) => check(p.id, 'source', p.source_ids));
  seed.evidence.forEach((e) => {
    check(e.id, 'source', e.source_ids);
    check(e.id, 'project', [e.project_id]);
    if (e.reuse_status === 'citable_public' && seed.sources.some((s) => e.source_ids.includes(s.id) && s.verification !== 'verified_public')) {
      out.push(`${e.id}: citable claim uses an unverified source`);
    }
  });
  seed.opportunities.forEach((o) => {
    check(o.id, 'source', [...o.source_ids, ...[o.program_commitment, o.previous_round_awards].flatMap((x) => (x ? [x.source_id] : []))]);
    check(o.id, 'evidence', o.evidence_ids);
    check(o.id, 'project', o.project_ids);
  });
  seed.posts.forEach((p) => {
    check(p.id, 'source', [...p.source_ids, ...Object.keys(p.variant_dates)]);
    check(p.id, 'evidence', p.evidence_ids);
  });
  seed.watchlist.forEach((w) => check(w.id, 'source', w.source_ids));
  return out;
}

export function parseSeed(raw: unknown): Seed {
  const r = seedSchema.safeParse(raw);
  if (!r.success) throw new Error(`Seed data is invalid.\n${issueText(r.error).join('\n')}`);
  const issues = seedReferenceIssues(r.data);
  if (issues.length) throw new Error(`Seed data is invalid.\n${issues.join('\n')}`);
  return r.data;
}

/* ---------- Local state (decisions and user-added records) ---------- */

const leadSchema = z.strictObject({
  id: z.string().regex(/^U-[A-Za-z0-9-]{4,60}$/, 'must be a user lead ID (U-…)'),
  title: z.string().trim().min(1, 'is required').max(200), track: z.string().trim().min(1, 'is required').max(200), url,
  kind: z.enum(LEAD_KINDS), classification: z.enum(CLASSIFICATIONS), applicant_scope: z.enum(APPLICANT_SCOPES),
  deadline: z.string().nullable(), deadline_precision: z.enum(DEADLINE_PRECISIONS), effort: z.enum(EFFORT_LEVELS),
  summary: z.string().max(5000), project_ids: z.array(id).max(3), created_at: at, updated_at: at,
}).superRefine(deadlineRule);

const userSourceSchema = z.strictObject({
  id: z.string().regex(/^US-[A-Za-z0-9-]{4,60}$/, 'must be a user source ID (US-…)'),
  title: z.string().trim().min(1, 'is required').max(200), url, note: z.string().max(2000), added_at: at,
});

const checkIds = REVIEW_CHECKS.map((c) => c.id) as [ReviewCheckId, ...ReviewCheckId[]];

const decisionSchema = z.strictObject({
  applicant_entity: text, applicant_status: z.enum(ELIGIBILITY_STATUSES), eligibility_reason: text,
  eligibility_source_id: id.nullable(), eligibility_checked_on: date.nullable(),
  round_status: z.enum(ROUND_STATUSES), round_source_id: id.nullable(), round_checked_on: date.nullable(),
  selected_project_ids: z.array(id).nullable(), selected_evidence_ids: z.array(id).nullable(),
  fit_override: z.enum(FIT_LEVELS).nullable(), fit_reason: text, effort_override: z.enum(EFFORT_LEVELS).nullable(), effort_reason: text,
  recommendation_override: z.enum(RECOMMENDATIONS).nullable(), override_reason: text, resolved_missing: z.array(z.string().max(300)),
  workflow_status: z.enum(WORKFLOW_STATUSES), owner: text, next_action: text.nullable(),
  internal_deadline: date.nullable(), follow_up_date: date.nullable(), notes: text,
  consultation: z.strictObject({
    requested_at: at.nullable(), meeting_date: date.nullable(),
    questions: z.array(z.strictObject({ id, prompt: text, answer: text, requires_followup: z.boolean() })).max(3).nullable(),
    reviewer_label: text, faculty_decision: z.enum(FACULTY_DECISIONS).nullable(), decision_date: at.nullable(), decision_note: text,
  }),
  draft: z.strictObject({
    type: z.enum(DRAFT_TYPES), text: z.string().max(100_000), evidence_ids: z.array(id), missing_fields: z.array(z.string()),
    version: z.number().int().positive(), updated_at: at, is_template: z.boolean(), inputs_key: z.string(),
    history: z.array(z.strictObject({ version: z.number().int().positive(), type: z.enum(DRAFT_TYPES), text: z.string().max(100_000), saved_at: at })).max(10),
  }).nullable(),
  review: z.strictObject({
    checked: z.array(z.enum(checkIds)), decision: z.enum(REVIEW_DECISIONS).nullable(), reviewer_label: text, reviewed_at: at.nullable(),
    comments: text, missing_items: z.array(z.string()),
  }),
  submission: z.strictObject({ recorded_on: date, reference: text, outcome: text }).nullable(),
  events: z.array(z.strictObject({ at, type: z.string().max(80), note: text })).max(5000),
}).superRefine((d, ctx) => {
  const bad = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  const confirmed = d.applicant_status === 'confirmed_eligible' || d.applicant_status === 'confirmed_ineligible';
  if (confirmed && !(d.applicant_entity.trim() && d.eligibility_reason.trim() && d.eligibility_source_id && d.eligibility_checked_on)) {
    bad('applicant_status', 'a confirmed status needs an applicant, reason, source and check date');
  }
  if (d.round_status !== 'not_checked' && !(d.round_source_id && d.round_checked_on)) bad('round_status', 'a checked round needs a source and date');
  if (d.recommendation_override && !d.override_reason.trim()) bad('recommendation_override', 'an override needs a reason');
  if (d.fit_override && !d.fit_reason.trim()) bad('fit_override', 'a fit change needs a reason');
  if (d.workflow_status === 'submitted_manually' && !d.submission) bad('workflow_status', 'a recorded submission needs its details');
});

const localStateShape = {
  user_records: z.array(leadSchema).max(1000), user_sources: z.array(userSourceSchema).max(1000), decision_state: z.record(id, decisionSchema),
};
const localStateSchema = z.strictObject(localStateShape);
const envelopeSchema = z.strictObject({
  app_version: z.string(), schema_version: z.literal(SCHEMA_VERSION, `is not supported (expected ${SCHEMA_VERSION})`),
  snapshot_date: date, mode: z.literal('demo'), export_date: at, ...localStateShape,
});
export type ExportEnvelope = z.infer<typeof envelopeSchema>;

export type Parsed<T> = { ok: true; value: T } | { ok: false; issues: string[] };

function localReferenceIssues(s: LocalState, seed: Seed): string[] {
  const out: string[] = [];
  const seedIds = new Set(seed.opportunities.map((o) => o.id));
  const leadIds = new Set(s.user_records.map((l) => l.id));
  const sources = new Set([...seed.sources.map((x) => x.id), ...s.user_records.map((l) => `SRC-${l.id}`)]);
  const evidence = new Set(seed.evidence.map((e) => e.id));
  const projects = new Set(seed.projects.map((p) => p.id));
  duplicates(s.user_records.map((l) => l.id)).forEach((x) => out.push(`user_records: duplicate ID "${x}"`));
  duplicates(s.user_sources.map((l) => l.id)).forEach((x) => out.push(`user_sources: duplicate ID "${x}"`));
  const need = (where: string, known: Set<string>, ids: (string | null)[]) =>
    ids.forEach((x) => { if (x !== null && !known.has(x)) out.push(`${where}: unknown reference "${x}"`); });
  s.user_records.forEach((l) => need(l.id, projects, l.project_ids));
  for (const [key, d] of Object.entries(s.decision_state)) {
    if (!seedIds.has(key) && !leadIds.has(key)) out.push(`decision_state: unknown opportunity "${key}"`);
    need(key, sources, [d.eligibility_source_id, d.round_source_id]);
    need(key, evidence, [...(d.selected_evidence_ids ?? []), ...(d.draft?.evidence_ids ?? [])]);
    need(key, projects, d.selected_project_ids ?? []);
  }
  return out;
}

export function parseLocalState(raw: unknown, seed: Seed): Parsed<LocalState> {
  const r = localStateSchema.safeParse(raw);
  if (!r.success) return { ok: false, issues: issueText(r.error) };
  const issues = localReferenceIssues(r.data, seed);
  return issues.length ? { ok: false, issues } : { ok: true, value: r.data };
}

export function toEnvelope(s: LocalState, snapshotDate: string, now: Date): ExportEnvelope {
  return { app_version: APP_VERSION, schema_version: SCHEMA_VERSION, snapshot_date: snapshotDate, mode: 'demo', export_date: now.toISOString(), ...s };
}

/** All-or-nothing: any problem rejects the whole file. */
export function parseImport(json: string, seed: Seed): Parsed<LocalState> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, issues: ['This file is not valid JSON.'] };
  }
  const r = envelopeSchema.safeParse(raw);
  if (!r.success) return { ok: false, issues: issueText(r.error) };
  const { user_records, user_sources, decision_state } = r.data;
  return parseLocalState({ user_records, user_sources, decision_state }, seed);
}

export interface ImportPreview { added: string[]; changed: string[]; removed: string[] }
export function previewImport(current: LocalState, next: LocalState): ImportPreview {
  const flat = (s: LocalState): Map<string, string> => new Map([
    ...s.user_records.map((x): [string, string] => [`Lead ${x.title} (${x.id})`, JSON.stringify(x)]),
    ...s.user_sources.map((x): [string, string] => [`Source request ${x.title} (${x.id})`, JSON.stringify(x)]),
    ...Object.entries(s.decision_state).map(([k, v]): [string, string] => [`Decisions for ${k}`, JSON.stringify(v)]),
  ]);
  const a = flat(current);
  const b = flat(next);
  return {
    added: [...b.keys()].filter((k) => !a.has(k)),
    changed: [...b.keys()].filter((k) => a.has(k) && a.get(k) !== b.get(k)),
    removed: [...a.keys()].filter((k) => !b.has(k)),
  };
}

/* ---------- Lead form ---------- */

export interface LeadForm {
  title: string; track: string; url: string; kind: UserLead['kind']; classification: UserLead['classification'];
  applicant_scope: UserLead['applicant_scope']; deadline_precision: UserLead['deadline_precision'];
  deadline_date: string; deadline_time: string; deadline_offset: string;
  effort: UserLead['effort']; summary: string; project_ids: string[];
}
export type FieldErrors = Partial<Record<keyof LeadForm, string>>;

export function validateLead(f: LeadForm, meta: { id: string; created_at: string; updated_at: string }):
  { ok: true; lead: UserLead } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  if (!f.title.trim()) errors.title = 'Enter a sponsor or program name.';
  if (!f.track.trim()) errors.track = 'Enter the track or round, for example "Spring 2027".';
  const href = safeUrl(f.url);
  if (!href) errors.url = 'Enter a full public link starting with https:// or http://.';
  let deadline: string | null = null;
  if (f.deadline_precision !== 'unknown') {
    if (!isIsoDate(f.deadline_date)) errors.deadline_date = 'Enter a real date, or choose "Unknown".';
    else if (f.deadline_precision === 'date_only') deadline = f.deadline_date;
    else {
      const stamp = `${f.deadline_date}T${f.deadline_time}:00${f.deadline_offset}`;
      if (!f.deadline_time) errors.deadline_time = 'Enter the time stated by the sponsor.';
      else if (!f.deadline_offset) errors.deadline_offset = 'Choose the timezone stated by the sponsor.';
      else if (!isIsoTimestamp(stamp)) errors.deadline_time = 'Enter a valid time.';
      else deadline = stamp;
    }
  }
  if (Object.keys(errors).length || !href) return { ok: false, errors };
  const parsed = leadSchema.safeParse({
    ...meta, title: f.title.trim(), track: f.track.trim(), url: href, kind: f.kind, classification: f.classification,
    applicant_scope: f.applicant_scope, deadline, deadline_precision: f.deadline_precision, effort: f.effort,
    summary: f.summary.trim(), project_ids: f.project_ids,
  });
  if (parsed.success) return { ok: true, lead: parsed.data };
  for (const i of parsed.error.issues) errors[i.path[0] as keyof LeadForm] = i.message;
  return { ok: false, errors };
}
