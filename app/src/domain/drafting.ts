import { formatDate } from './dates';
import { classificationLabel, draftTypeLabel, eligibilityLabel, facultyDecisionLabel, recommendationLabel, usd } from './labels';
import type { MatchedEvidence } from './retrieval';
import type { Screening } from './screening';
import { defaultQuestions } from './workflow';
import type { AsOf, DecisionState, DraftType, Evidence, Opportunity, Project, Source } from './types';

export interface DraftInput {
  opportunity: Opportunity;
  decision: DecisionState;
  screening: Screening;
  evidence: MatchedEvidence[];
  projects: Project[];
  sources: Source[];
  asOf: AsOf;
}
export interface GeneratedDraft {
  type: DraftType;
  text: string;
  evidence_ids: string[];
  missing_fields: string[];
}

/** The facts choose the template. An override can stop a draft, but cannot unlock an application. */
export function draftTypeFor(d: DecisionState, s: Screening): DraftType {
  const stopped = ['monitor', 'research', 'skip', 'hold'] as const;
  const halted = (r: string) => (stopped as readonly string[]).includes(r);
  if (halted(s.suggested) || halted(s.effective)) return 'monitoring_memo';
  if (d.consultation.faculty_decision === 'hold' || d.consultation.faculty_decision === 'decline') return 'monitoring_memo';
  if (s.suggested === 'explore_contact') return s.route === 'interest_form' ? 'host_brief' : 'intro';
  if (s.route === 'open' && s.scope === 'individual' && s.deadline.state !== 'unknown') return 'fellowship_checklist';
  if (s.suggested === 'prepare') return 'grant_outline';
  return 'verification_memo';
}

export const openMissing = (o: Opportunity, d: DecisionState): string[] =>
  o.missing_information.filter((m) => !d.resolved_missing.includes(m));

const cite = (e: Evidence): string => `${e.claim} [${e.id}]`;
const withLimits = (e: Evidence): string => `- ${cite(e)}\n  Limits: ${e.limitations}`;

/** Citable findings and pilot results can support a need statement. Everything else is labelled context. */
export const isProof = (e: Evidence): boolean => e.reuse_status === 'citable_public' && (e.kind === 'finding' || e.kind === 'pilot');

export function sourceLines(sourceIds: string[], sources: Source[]): string[] {
  return sources
    .filter((s) => sourceIds.includes(s.id))
    .map((s) => `- ${s.title}: ${s.url} (${s.checked_on ? `checked ${formatDate(s.checked_on)}` : 'not verified'})`);
}

export function generateDraft(input: DraftInput): GeneratedDraft {
  const { opportunity: o, decision: d, screening: s, sources, projects, asOf } = input;
  const type = draftTypeFor(d, s);
  const evidence = input.evidence.map((m) => m.evidence);
  const proof = evidence.filter(isProof);
  const context = evidence.filter((e) => !isProof(e));
  const missing = openMissing(o, d);
  const answers = (d.consultation.questions ?? defaultQuestions(o, s));
  const answered = answers.filter((q) => q.answer.trim());
  const projectNames = projects.map((p) => p.name).join(', ') || '[Choose a project]';
  const applicant = d.applicant_entity.trim() || '[Confirm applicant]';

  const out: string[] = [
    `# ${draftTypeLabel[type]}: ${o.title}, ${o.track}`,
    `Template draft · internal preview · not for submission`,
    `As of ${formatDate(asOf.date)} · Route: ${classificationLabel[s.route]} · Deadline: ${s.deadline.label}`,
    `Applicant: ${applicant} (${eligibilityLabel[d.applicant_status].toLowerCase()}) · Projects: ${projectNames}`,
  ];
  const section = (title: string, lines: string[]) => out.push('', `## ${title}`, ...lines);
  const answersSection = () => {
    if (answered.length || d.consultation.faculty_decision) {
      section('From the consultation', [
        ...(d.consultation.faculty_decision
          ? [`- Decision: ${facultyDecisionLabel[d.consultation.faculty_decision]}${d.consultation.decision_note ? `. ${d.consultation.decision_note}` : ''}`]
          : []),
        ...answered.map((q) => `- ${q.prompt}\n  ${q.answer.trim()}${q.requires_followup ? ' [Needs follow-up]' : ''}`),
      ]);
    }
  };
  const unresolvedSection = () => {
    const applicantLine = d.applicant_entity.trim()
      ? `- Applicant: ${applicant}, ${eligibilityLabel[d.applicant_status].toLowerCase()}`
      : '- Applicant: [Confirm legal entity and eligibility]';
    section('Unresolved before any external use', [
      applicantLine,
      '- Partner: [Confirm partner, role and permission to be named]',
      '- Budget: [Add confirmed costs; none are assumed here]',
      '- Overlap: [List existing and pending funding for the same work]',
      ...missing.map((m) => `- Open item: ${m}`),
    ]);
  };
  const evidenceSection = (title = 'Evidence and its limits') =>
    section(title, proof.length ? proof.map(withLimits) : ['[No citable evidence selected]']);
  const contextSection = () => {
    if (context.length) section('Context and plans, not results', context.map((e) => `- (${e.kind.replaceAll('_', ' ')}) ${cite(e)}\n  Limits: ${e.limitations}`));
  };
  const proposed = () =>
    section('Proposed next work', [answered.length
      ? 'Shape this from the consultation answers above. [State one deliverable, who does it and by when]'
      : '[State the new work this support would pay for, separate from work already funded]']);

  switch (type) {
    case 'intro': {
      const ids = new Set(evidence.map((e) => e.id));
      const cited = [...(o.sample_internal_intro ?? '').matchAll(/\[(K\d+[a-z]?)\]/g)].map((m) => m[1]!);
      // The seeded paragraph is used only while every claim it cites is still selected.
      const usable = cited.length > 0 && cited.every((id) => ids.has(id));
      section('Why this funder', [o.reason]);
      section('Introduction', [usable
        ? o.sample_internal_intro!
        : `${proof.slice(0, 2).map(cite).join(' ') || '[Select citable evidence]'} We would like to discuss whether this work fits your priorities. [Confirm applicant, partner permission, scope, overlap and costs before sharing externally.]`]);
      answersSection();
      section('Relevant activities', projects.length ? projects.map((p) => `- ${p.name} (${p.status}): ${p.summary}`) : ['[Choose a project]']);
      evidenceSection();
      contextSection();
      proposed();
      unresolvedSection();
      break;
    }
    case 'host_brief':
      section('What we would be asking', ['Express interest in hosting in a future cohort. This is not an application, and no host deadline is known.', o.reason]);
      section('Host organization', [
        `- Legal entity: ${applicant}`,
        '- Technical supervisor: [Name and role]',
        '- Current technical team: [Describe]',
        '- Work for the engineer: [One defined project]',
      ]);
      answersSection();
      section('Relevant activities', projects.map((p) => `- ${p.name} (${p.status}): ${p.summary}`));
      evidenceSection();
      contextSection();
      proposed();
      unresolvedSection();
      break;
    case 'grant_outline':
      section('Need', proof.length ? [proof.slice(0, 2).map(cite).join(' ')] : ['[Select citable evidence of need]']);
      answersSection();
      section('Relevant activities', projects.map((p) => `- ${p.name} (${p.status}): ${p.summary}`));
      evidenceSection();
      contextSection();
      proposed();
      section('Evaluation', ['[How success would be measured. Do not state expected outcomes as achieved]']);
      section('Budget', ['[Confirmed costs only]']);
      unresolvedSection();
      break;
    case 'fellowship_checklist':
      section('Who this is for', [
        'One named, consenting individual applies. This is not a route to an institutional grant.',
        `Individual deadline: ${s.deadline.label}.`, o.reason,
      ]);
      section('The candidate must supply', [
        `- Candidate: ${applicant === '[Confirm applicant]' ? '[Name, with consent]' : applicant}`,
        '- Work history that meets the stated experience: [Candidate to provide]',
        '- Work authorization: [Candidate to confirm]',
        '- Availability for the full commitment: [Candidate to confirm]',
        '- Host match: [Confirm process with the sponsor]',
      ]);
      answersSection();
      section('Do not write for the candidate', ['No résumé, personal statement or experience is generated here.']);
      section('Still open', missing.length ? missing.map((m) => `- ${m}`) : ['- [Recheck sponsor requirements before applying]']);
      break;
    case 'verification_memo':
      section('Why there is no application draft yet', [s.why]);
      section('Check with the sponsor', [
        '- Is this round current? [Link the official notice]',
        '- Who may apply, and does our applicant qualify?',
        '- What is the deadline, with time and timezone?',
        '- What documents, match or reporting are required?',
      ]);
      answersSection();
      if (evidence.length) { evidenceSection('Possibly relevant evidence'); contextSection(); }
      unresolvedSection();
      break;
    case 'monitoring_memo':
      section('Status', [
        `Current suggestion: ${recommendationLabel[s.effective]}. ${s.why}`, o.reason,
        ...(d.override_reason ? [`Reviewer note: ${d.override_reason}`] : []),
        'No application is drafted for this track.',
      ]);
      answersSection();
      section('What to watch', [
        `- ${d.next_action ?? o.next_action}`,
        ...(d.follow_up_date ? [`- Follow up on ${formatDate(d.follow_up_date)}`] : ['- Follow-up date: [Set one in Tracking]']),
      ]);
      section('What would change this', missing.length ? missing.map((m) => `- ${m}`) : ['- A new, dated call from the sponsor']);
      if (evidence.length) { evidenceSection('Evidence to keep on hand'); contextSection(); }
      break;
  }
  const used = type === 'fellowship_checklist' ? [] : evidence;
  if (o.program_commitment && type !== 'fellowship_checklist') {
    section('Amounts', [`${usd(o.program_commitment.amount_usd)} is a program-level figure (${o.program_commitment.scope}). The individual award size is unknown.`]);
  }
  section('Sources', sourceLines([...new Set([...o.source_ids, ...used.flatMap((e) => e.source_ids)])], sources));
  return { type, text: out.join('\n'), evidence_ids: used.map((e) => e.id), missing_fields: missing };
}

/** Changes whenever something the template reads changes. */
export function draftInputsKey(input: DraftInput): string {
  const { opportunity: o, decision: d, screening: s } = input;
  return JSON.stringify([
    draftTypeFor(d, s), s.route, s.effective, d.applicant_entity, d.applicant_status, input.projects.map((p) => p.id),
    input.evidence.map((m) => m.evidence.id), d.resolved_missing,
    (d.consultation.questions ?? []).map((q) => [q.prompt, q.answer, q.requires_followup]),
    d.consultation.faculty_decision, d.consultation.decision_note, d.override_reason, d.next_action, d.follow_up_date,
    [o.title, o.track, o.reason, o.deadline],
  ]);
}
