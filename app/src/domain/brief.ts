import { formatDate } from './dates';
import { openMissing, sourceLines, type DraftInput } from './drafting';
import { classificationLabel, eligibilityLabel, kindLabel, recommendationLabel, usd, workflowLabel } from './labels';

export function briefMarkdown({ opportunity: o, decision: d, screening: s, evidence, projects, sources, asOf }: DraftInput): string {
  const missing = openMissing(o, d);
  const dash = (xs: string[], none: string) => (xs.length ? xs.map((x) => `- ${x}`) : [`- ${none}`]);
  const amounts: string[] = [`Award amount: ${o.individual_award_amount_usd === null ? 'unknown' : usd(o.individual_award_amount_usd)}`];
  if (o.program_commitment) amounts.push(`Program-level figure, not an award: ${usd(o.program_commitment.amount_usd)}. ${o.program_commitment.scope}`);
  if (o.previous_round_awards) amounts.push(`Past awards to others: ${usd(o.previous_round_awards.amount_usd)} across ${o.previous_round_awards.number_of_projects} projects`);
  return [
    `# Decision brief: ${o.title}, ${o.track}`,
    `Grant Desk rule-based demo · as of ${formatDate(asOf.date)} · internal`,
    '',
    `**Suggested decision:** ${recommendationLabel[s.suggested]}. ${s.why}`,
    ...(d.recommendation_override ? [`**Reviewer override:** ${recommendationLabel[d.recommendation_override]}. ${d.override_reason}`] : []),
    `**Next action:** ${d.next_action ?? o.next_action}`,
    `**Owner:** ${d.owner || 'Unassigned'}`,
    `**Workflow:** ${workflowLabel[d.workflow_status]}`,
    '',
    '## Facts',
    `- Type: ${kindLabel(o.kind)}`,
    `- Route: ${classificationLabel[s.route]} (${o.application_access})`,
    `- Deadline: ${s.deadline.label}. ${s.deadline.note}`,
    `- Funder accepts: ${o.applicant_type}`,
    `- Funder criteria: ${o.eligibility}`,
    `- Our applicant: ${d.applicant_entity || 'not named'}, ${eligibilityLabel[d.applicant_status].toLowerCase()}`,
    `- Fit: ${s.fit.level}. ${s.fit.reason}${s.fit.byReviewer ? ' (reviewer)' : ''}`,
    `- Workload: ${s.effort.level === 'not_applicable' ? 'not applicable, round closed' : `${s.effort.level}, estimated`}. ${s.effort.reason}`,
    ...amounts.map((a) => `- ${a}`),
    `- Projects: ${projects.map((p) => p.name).join(', ') || 'none matched'}`,
    `- Last checked: ${o.checked_on ? formatDate(o.checked_on) : 'never'}`,
    ...(s.conflicts.length ? ['', '## Conflicts', ...dash(s.conflicts, '')] : []),
    ...(s.staleWarning ? ['', s.staleWarning] : []),
    '',
    '## Evidence and limits',
    ...(evidence.length
      ? evidence.map(({ evidence: e }) => `- [${e.id}] ${e.claim}\n  Limits: ${e.limitations}`)
      : ['- No matching evidence. That can be a valid result.']),
    '',
    '## Still unknown',
    ...dash(missing, 'Nothing listed'),
    '',
    '## Sources',
    ...sourceLines([...new Set([...o.source_ids, ...evidence.flatMap((m) => m.evidence.source_ids)])], sources),
  ].join('\n');
}
