import { useState } from 'react';
import { useStore, type TrackView } from '../../app/store';
import { ConfirmDialog, CopyButton, Field, TextField, download } from '../../components/ui';
import { formatStamp } from '../../domain/dates';
import { draftInputsKey, draftTypeFor } from '../../domain/drafting';
import { draftTypeLabel, reviewDecisionLabel } from '../../domain/labels';
import { REVIEW_CHECKS, REVIEW_DECISIONS, type DecisionState, type Draft, type DraftVersion } from '../../domain/types';
import { logEvent, recordReview, reviewBlock, reviewIsStale } from '../../domain/workflow';

const archive = (d: Draft): DraftVersion[] =>
  [{ version: d.version, type: d.type, text: d.text, saved_at: d.updated_at }, ...d.history].slice(0, 10);

export function DraftReviewTab({ track }: { track: TrackView }) {
  const { opportunity: o, decision: d, screening: s } = track;
  const { update, generator } = useStore();
  const [confirming, setConfirming] = useState<'regenerate' | DraftVersion | null>(null);
  const draft = d.draft;
  const type = draftTypeFor(d, s);
  const stale = draft && draft.inputs_key !== draftInputsKey(track);

  const generate = () => update(o.id, (x, now) => {
    const g = generator.generate(track);
    const next: Draft = {
      ...g, version: (x.draft?.version ?? 0) + 1, updated_at: now.toISOString(), is_template: true,
      inputs_key: draftInputsKey(track), history: x.draft ? archive(x.draft) : [],
    };
    const canAdvance = (['qualified', 'consultation_complete', 'changes_requested'] as const).some((w) => w === x.workflow_status)
      && g.type !== 'monitoring_memo' && g.type !== 'verification_memo';
    return logEvent({ ...x, draft: next, workflow_status: canAdvance ? 'drafting' : x.workflow_status },
      'draft', `Generated ${draftTypeLabel[g.type]} from template, version ${next.version}`, now);
  });
  const setText = (text: string) => update(o.id, (x, now) =>
    x.draft ? { ...x, draft: { ...x.draft, text, is_template: false, updated_at: now.toISOString() } } : x);
  const restore = (v: DraftVersion) => update(o.id, (x, now) => x.draft ? logEvent({
    ...x, draft: { ...x.draft, type: v.type, text: v.text, version: x.draft.version + 1, updated_at: now.toISOString(), is_template: false, history: archive(x.draft) },
  }, 'draft', `Restored version ${v.version}`, now) : x);
  const patch = (p: Partial<DecisionState['review']>) => update(o.id, (x) => ({ ...x, review: { ...x.review, ...p } }));

  return (
    <>
      <p>
        Right template for this track: <strong>{draftTypeLabel[type]}</strong>.
        {type === 'monitoring_memo' && ' No application is drafted for closed, ineligible, on-hold or research-only tracks.'}
        {type === 'verification_memo' && ' Open facts must be checked before a proposal draft makes sense.'}
      </p>
      {!draft && <button type="button" className="primary" onClick={generate}>Create draft from template</button>}
      {draft && (
        <>
          <p className="chips"><strong>Template draft · internal preview</strong>
            <span className="meta">{draftTypeLabel[draft.type]} · version {draft.version} · {draft.is_template ? 'unedited' : 'edited by you'} · updated {new Date(draft.updated_at).toLocaleString()}</span></p>
          {stale && <p className="notice warn">Facts, answers or evidence changed after this draft was created. Your text is untouched. Create it again to use the new inputs.</p>}
          <Field label="Draft text" hint="Text in [brackets] still needs a person. Edits save as you type.">
            {(p) => <textarea {...p} className="draft" rows={24} maxLength={100_000} value={draft.text} onChange={(e) => setText(e.target.value)} />}
          </Field>
          <div className="actions start">
            <button type="button" onClick={() => (draft.is_template ? generate() : setConfirming('regenerate'))}>Create again from template</button>
            <CopyButton text={draft.text} label="Copy draft" />
            <button type="button" onClick={() => download(`grant-desk-draft-${o.id}-v${draft.version}.md`, draft.text, 'text/markdown')}>Download draft (.md)</button>
          </div>
          {draft.history.length > 0 && (
            <details>
              <summary>Earlier versions ({draft.history.length})</summary>
              {draft.history.map((v) => (
                <details key={`${v.version}-${v.saved_at}`}>
                  <summary>Version {v.version}, {new Date(v.saved_at).toLocaleString()}</summary>
                  <pre className="wrap">{v.text}</pre>
                  <button type="button" className="small" onClick={() => setConfirming(v)}>Restore version {v.version}</button>
                </details>
              ))}
            </details>
          )}
        </>
      )}

      <h3>Ten-minute review</h3>
      <fieldset>
        <legend>Checked by the reviewer</legend>
        {REVIEW_CHECKS.map((c) => (
          <label key={c.id} className="check">
            <input type="checkbox" checked={d.review.checked.includes(c.id)}
              onChange={(e) => patch({ checked: e.target.checked ? [...d.review.checked, c.id] : d.review.checked.filter((x) => x !== c.id) })} /> {c.label}
          </label>
        ))}
      </fieldset>
      <TextField label="Review comments and unresolved issues" multiline rows={3} value={d.review.comments} onChange={(v) => patch({ comments: v })} />
      <TextField label="Reviewer label (optional)" value={d.review.reviewer_label} onChange={(v) => patch({ reviewer_label: v })} />
      <div className="actions start" role="group" aria-label="Record review">
        {REVIEW_DECISIONS.map((x) => (
          <button key={x} type="button" aria-pressed={d.review.decision === x} disabled={reviewBlock(d, s, x) !== null} onClick={() => update(o.id, (y, now) => recordReview(y, s, x, now))}>
            {reviewDecisionLabel[x]}
          </button>
        ))}
      </div>
      {reviewBlock(d, s, 'approve_preparation') && <p className="meta">Approval unavailable: {reviewBlock(d, s, 'approve_preparation')}</p>}
      <p className="meta" role="status">
        {d.review.decision
          ? `${reviewDecisionLabel[d.review.decision]} recorded ${formatStamp(d.review.reviewed_at)}. ${d.review.missing_items.length} checks were open.`
          : 'No review recorded.'} Approval means keep preparing internally. It never submits anything.
      </p>
      {reviewIsStale(d) && <p className="notice warn">The draft changed after this review. Review it again before relying on the decision.</p>}
      {confirming && (
        <ConfirmDialog title={confirming === 'regenerate' ? 'Replace your edited draft?' : `Restore version ${confirming.version}?`}
          confirmLabel={confirming === 'regenerate' ? 'Replace draft' : 'Restore'} onClose={() => setConfirming(null)}
          onConfirm={() => (confirming === 'regenerate' ? generate() : restore(confirming))}>
          <p>The current text moves to earlier versions, where you can restore it.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
