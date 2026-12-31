import { useState, type FormEvent } from 'react';
import { useStore, type TrackView } from '../../app/store';
import { EvidenceCard } from '../../components/EvidenceCard';
import { CopyButton, DateField, EligibilityChip, RecommendationChip, SelectField, TextField, download } from '../../components/ui';
import { briefMarkdown } from '../../domain/brief';
import { formatDate, localDate } from '../../domain/dates';
import { openMissing } from '../../domain/drafting';
import { eligibilityLabel, kindLabel, recommendationLabel, roundLabel, usd } from '../../domain/labels';
import {
  EFFORT_LEVELS, ELIGIBILITY_STATUSES, FIT_LEVELS, RECOMMENDATIONS, ROUND_STATUSES, type EffortLevel, type FitLevel, type Recommendation,
} from '../../domain/types';
import { assessmentErrors, logEvent, type Assessment } from '../../domain/workflow';
import { effortText } from './OpportunitiesPage';

export function BriefTab({ track }: { track: TrackView }) {
  const { opportunity: o, decision: d, screening: s, match, projects } = track;
  const { seed, sources, update } = useStore();
  const md = briefMarkdown(track);
  const missing = openMissing(o, d);
  const ownIds = match.selected.filter((m) => m.origin !== 'required_caveat').map((m) => m.evidence.id);
  const choose = (ids: string[], note: string) => update(o.id, (x, now) => logEvent({ ...x, selected_evidence_ids: ids }, 'evidence', note, now));
  const customised = d.selected_evidence_ids !== null || d.selected_project_ids !== null;

  return (
    <>
      <section className="decision" aria-label="Suggested decision">
        <ol className="rail">
          {s.steps.map((step) => <li key={step.name}><span className="meta">{step.name}</span><strong>{kindLabel(step.result)}</strong><span>{step.detail}</span></li>)}
        </ol>
        <div className="verdict">
          <p><span className="meta">Suggested by the rules</span> <RecommendationChip value={s.suggested} /></p>
          <p>{s.why}</p>
          {d.recommendation_override && (
            <p><span className="meta">Reviewer override</span> <RecommendationChip value={d.recommendation_override} /> {d.override_reason}</p>
          )}
          <p><strong>Next:</strong> {d.next_action ?? o.next_action} <span className="meta">Owner: {d.owner || 'unassigned'}</span></p>
          <div className="actions start">
            <CopyButton text={md} label="Copy brief" />
            <button type="button" onClick={() => download(`grant-desk-brief-${o.id}.md`, md, 'text/markdown')}>Download brief (.md)</button>
          </div>
        </div>
      </section>

      <h3>Facts</h3>
      <dl className="facts">
        <dt>Deadline</dt><dd>{s.deadline.label}<span className="meta">{s.deadline.note}</span></dd>
        {o.historical_full_proposal_due && <><dt>Invited full proposal</dt><dd>{formatDate(o.historical_full_proposal_due)}<span className="meta">Historical stage of the same closed round</span></dd></>}
        <dt>Access</dt><dd>{o.application_access}</dd>
        <dt>Funder accepts</dt><dd>{o.applicant_type}<span className="meta">{o.eligibility}</span></dd>
        <dt>Our applicant</dt><dd>{d.applicant_entity || 'Not named'} <EligibilityChip value={d.applicant_status} />
          {d.eligibility_checked_on && <span className="meta">Checked {formatDate(d.eligibility_checked_on)}. {d.eligibility_reason}</span>}</dd>
        <dt>Fit</dt><dd>{kindLabel(s.fit.level)}<span className="meta">{s.fit.reason}{s.fit.byReviewer ? ' (reviewer)' : ''}</span></dd>
        <dt>Effort</dt><dd>{effortText(track)}<span className="meta">{s.effort.reason}</span></dd>
        <dt>Award amount</dt><dd>{o.individual_award_amount_usd === null ? 'Unknown' : usd(o.individual_award_amount_usd)}
          {o.program_commitment && <span className="meta">{usd(o.program_commitment.amount_usd)} is program-level, not an award: {o.program_commitment.scope}</span>}
          {o.previous_round_awards && <span className="meta">Past awards to others: {usd(o.previous_round_awards.amount_usd)} across {o.previous_round_awards.number_of_projects} projects</span>}</dd>
        <dt>{track.isUserLead ? 'Your summary' : 'Analyst note (seed)'}</dt><dd className="pre">{o.reason}
          {o.recommendation && <span className="meta">Seed suggestion: {o.recommendation === 'verify_individual' ? 'Verify, individual applicant' : recommendationLabel[o.recommendation]}. Not a faculty decision.</span>}</dd>
        <dt>Last checked</dt><dd>{o.checked_on ? formatDate(o.checked_on) : 'Never'}
          {d.round_status !== 'not_checked' && <span className="meta">{roundLabel[d.round_status]}, {formatDate(d.round_checked_on)}</span>}</dd>
      </dl>

      <h3>Still unknown</h3>
      <ul className="checks">
        {o.missing_information.map((m) => (
          <li key={m}><label className="check">
            <input type="checkbox" checked={!missing.includes(m)} onChange={(e) => {
              const on = e.target.checked;
              update(o.id, (x, now) => logEvent({ ...x, resolved_missing: on ? [...x.resolved_missing, m] : x.resolved_missing.filter((y) => y !== m) },
                'unknowns', `${on ? 'Marked resolved' : 'Reopened'}: ${m}`, now));
            }} /> {m} {!missing.includes(m) && <span className="meta">resolved</span>}
          </label></li>
        ))}
      </ul>

      <h3>Matching evidence</h3>
      <p className="meta">Matched by keyword and curated links, not AI. {projects.length ? '' : 'No project theme matched, which can be a valid result.'}</p>
      <fieldset className="inline">
        <legend>Projects to match (up to 3)</legend>
        {seed.projects.map((p) => {
          const on = match.projectIds.includes(p.id);
          return (
            <label key={p.id} className="check">
              <input type="checkbox" checked={on} disabled={!on && match.projectIds.length >= 3} onChange={() => {
                const ids = on ? match.projectIds.filter((x) => x !== p.id) : [...match.projectIds, p.id];
                update(o.id, (x, now) => logEvent({ ...x, selected_project_ids: ids }, 'evidence', `Projects: ${ids.join(', ') || 'none'}`, now));
              }} /> {p.name}
            </label>
          );
        })}
      </fieldset>
      {customised && (
        <button type="button" onClick={() => update(o.id, (x, now) => logEvent({ ...x, selected_evidence_ids: null, selected_project_ids: null }, 'evidence', 'Selection reset', now))}>
          Reset to the original selection
        </button>
      )}
      <div className="cards">
        {match.selected.map((m) => (
          <EvidenceCard key={m.evidence.id} evidence={m.evidence} projects={seed.projects} sources={sources} why={m.why}
            action={m.origin === 'required_caveat' ? undefined
              : <button type="button" className="small" aria-label={`Remove ${m.evidence.id}`} onClick={() => choose(ownIds.filter((x) => x !== m.evidence.id), `Removed ${m.evidence.id}`)}>Remove</button>} />
        ))}
      </div>
      {match.selected.length === 0 && <p className="empty">No evidence selected.</p>}
      {match.suggestions.length > 0 && (
        <details>
          <summary>Other evidence from these projects ({match.suggestions.length})</summary>
          <div className="cards">
            {match.suggestions.map((m) => (
              <EvidenceCard key={m.evidence.id} evidence={m.evidence} projects={seed.projects} sources={sources} why={m.why}
                action={<button type="button" className="small" aria-label={`Add ${m.evidence.id}`} onClick={() => choose([...ownIds, m.evidence.id], `Added ${m.evidence.id}`)}>Add</button>} />
            ))}
          </div>
        </details>
      )}

      <details>
        <summary>Record an applicant or round check</summary>
        <AssessmentForm track={track} />
      </details>
      <details>
        <summary>Change fit, effort or the suggestion</summary>
        <JudgmentForm track={track} />
      </details>
    </>
  );
}

function AssessmentForm({ track: { opportunity: o, decision: d } }: { track: TrackView }) {
  const { sources, update } = useStore();
  const [a, setA] = useState<Assessment>({
    applicant_entity: d.applicant_entity, applicant_status: d.applicant_status, eligibility_reason: d.eligibility_reason,
    eligibility_source_id: d.eligibility_source_id, eligibility_checked_on: d.eligibility_checked_on,
    round_status: d.round_status, round_source_id: d.round_source_id, round_checked_on: d.round_checked_on,
  });
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const today = localDate(new Date());
  const set = (patch: Partial<Assessment>) => { setA((x) => ({ ...x, ...patch })); setSaved(false); };
  const sourceOptions = [['', 'Choose a source'] as const, ...sources.filter((s) => o.source_ids.includes(s.id)).map((s) => [s.id, s.title] as const)];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = assessmentErrors(a, today);
    setErrors(found);
    if (found.length) return;
    update(o.id, (x, now) => logEvent({ ...x, ...a }, 'check', `Applicant: ${eligibilityLabel[a.applicant_status]}. Round: ${roundLabel[a.round_status]}.`, now));
    setSaved(true);
  };
  return (
    <form onSubmit={submit} noValidate>
      <p>Open the sponsor page yourself first. A good fit does not make an applicant eligible.</p>
      <div className="form-grid">
        <TextField label="Exact applicant" hint="Legal entity, or a role such as “candidate A”" value={a.applicant_entity} onChange={(v) => set({ applicant_entity: v })} />
        <SelectField label="Eligibility" value={a.applicant_status} onChange={(v) => set({ applicant_status: v })} options={ELIGIBILITY_STATUSES.map((x) => [x, eligibilityLabel[x]] as const)} />
        <SelectField label="Eligibility source" value={a.eligibility_source_id ?? ''} onChange={(v) => set({ eligibility_source_id: v || null })} options={sourceOptions} />
        <DateField label="Eligibility checked on" max={today} value={a.eligibility_checked_on} onChange={(v) => set({ eligibility_checked_on: v })} />
      </div>
      <TextField label="Eligibility reason" multiline value={a.eligibility_reason} onChange={(v) => set({ eligibility_reason: v })} />
      <div className="form-grid">
        <SelectField label="Current round" value={a.round_status} onChange={(v) => set({ round_status: v })} options={ROUND_STATUSES.map((x) => [x, roundLabel[x]] as const)} />
        <SelectField label="Round source" value={a.round_source_id ?? ''} onChange={(v) => set({ round_source_id: v || null })} options={sourceOptions} />
        <DateField label="Round checked on" max={today} value={a.round_checked_on} onChange={(v) => set({ round_checked_on: v })} />
      </div>
      {errors.length > 0 && <ul className="error" role="alert">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
      <div className="actions start"><button type="submit" className="primary">Save check</button><span role="status" className="meta">{saved ? 'Saved' : ''}</span></div>
    </form>
  );
}

function JudgmentForm({ track: { opportunity: o, decision: d } }: { track: TrackView }) {
  const { update } = useStore();
  const [f, setF] = useState({
    fit: d.fit_override ?? ('' as FitLevel | ''), fitReason: d.fit_reason, effort: d.effort_override ?? ('' as EffortLevel | ''), effortReason: d.effort_reason,
    rec: d.recommendation_override ?? ('' as Recommendation | ''), recReason: d.override_reason,
  });
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const set = (patch: Partial<typeof f>) => { setF((x) => ({ ...x, ...patch })); setSaved(false); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if ((f.fit && !f.fitReason.trim()) || (f.effort && !f.effortReason.trim()) || (f.rec && !f.recReason.trim())) {
      return setError('Add a reason for each change.');
    }
    setError('');
    setSaved(true);
    update(o.id, (x, now) => logEvent({
      ...x, fit_override: f.fit || null, fit_reason: f.fitReason, effort_override: f.effort || null, effort_reason: f.effortReason,
      recommendation_override: f.rec || null, override_reason: f.recReason,
    }, 'judgment', `Fit: ${f.fit || 'default'}. Effort: ${f.effort || 'default'}. Decision: ${f.rec ? recommendationLabel[f.rec] : 'rule suggestion'}.`, now));
  };
  return (
    <form onSubmit={submit} noValidate>
      <p>Your view is shown beside the rule result. It cannot turn a closed or unverified call into an application draft.</p>
      <div className="form-grid">
        <SelectField label="Fit" value={f.fit} onChange={(v) => set({ fit: v })} options={[['', 'Use default'], ...FIT_LEVELS.map((x) => [x, kindLabel(x)] as const)]} />
        <TextField label="Fit reason" value={f.fitReason} onChange={(v) => set({ fitReason: v })} />
        <SelectField label="Effort" value={f.effort} onChange={(v) => set({ effort: v })} options={[['', 'Use default'], ...EFFORT_LEVELS.map((x) => [x, kindLabel(x)] as const)]} />
        <TextField label="Effort reason" value={f.effortReason} onChange={(v) => set({ effortReason: v })} />
        <SelectField label="Suggestion" value={f.rec} onChange={(v) => set({ rec: v })} options={[['', 'Use the rule result'], ...RECOMMENDATIONS.map((x) => [x, recommendationLabel[x]] as const)]} />
        <TextField label="Reason for override" value={f.recReason} onChange={(v) => set({ recReason: v })} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions start"><button type="submit" className="primary">Save changes</button><span role="status" className="meta">{saved ? 'Saved' : ''}</span></div>
    </form>
  );
}
