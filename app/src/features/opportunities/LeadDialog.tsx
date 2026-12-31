import { useState, type FormEvent } from 'react';
import { useStore } from '../../app/store';
import { DateField, Dialog, Field, SelectField, TextField } from '../../components/ui';
import { validateLead, type FieldErrors, type LeadForm } from '../../data/validation';
import { classificationLabel, kindLabel } from '../../domain/labels';
import { canonicalUrl, safeUrl } from '../../domain/leads';
import { APPLICANT_SCOPES, CLASSIFICATIONS, EFFORT_LEVELS, LEAD_KINDS, type UserLead } from '../../domain/types';

const OFFSETS = [
  ['', 'Choose'], ['-08:00', 'Pacific standard (UTC-08:00)'], ['-07:00', 'Pacific daylight / Mountain standard (UTC-07:00)'],
  ['-06:00', 'Central standard / Mountain daylight (UTC-06:00)'], ['-05:00', 'Eastern standard / Central daylight (UTC-05:00)'],
  ['-04:00', 'Eastern daylight (UTC-04:00)'], ['+00:00', 'UTC'],
] as const;

function toForm(l?: UserLead): LeadForm {
  const stamp = l?.deadline_precision === 'timestamp' ? l.deadline : null;
  return {
    title: l?.title ?? '', track: l?.track ?? '', url: l?.url ?? '', kind: l?.kind ?? 'unknown', classification: l?.classification ?? 'unknown',
    applicant_scope: l?.applicant_scope ?? 'unknown', deadline_precision: l?.deadline_precision ?? 'unknown',
    deadline_date: l?.deadline?.slice(0, 10) ?? '', deadline_time: stamp?.slice(11, 16) ?? '',
    deadline_offset: stamp ? stamp.slice(19).replace(/^(\.\d+)/, '').replace('Z', '+00:00') : '',
    effort: l?.effort ?? 'unknown', summary: l?.summary ?? '', project_ids: l?.project_ids ?? [],
  };
}

export function LeadDialog({ lead, onClose, onSaved }: { lead?: UserLead; onClose: () => void; onSaved: (id: string) => void }) {
  const { seed, tracks, sources, saveLead } = useStore();
  const [form, setForm] = useState(() => toForm(lead));
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = <K extends keyof LeadForm>(k: K, v: LeadForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const href = safeUrl(form.url);
  const same = href
    ? tracks.filter((t) => t.opportunity.id !== lead?.id
      && sources.some((s) => t.opportunity.source_ids.includes(s.id) && canonicalUrl(s.url) === canonicalUrl(href)))
    : [];
  const duplicate = same.find((t) => t.opportunity.track.trim().toLowerCase() === form.track.trim().toLowerCase());
  // Keep an unusual imported offset selectable when editing.
  const offsets = OFFSETS.some(([v]) => v === form.deadline_offset) ? OFFSETS : [...OFFSETS, [form.deadline_offset, `UTC${form.deadline_offset}`] as const];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const r = validateLead(form, { id: lead?.id ?? `U-${crypto.randomUUID()}`, created_at: lead?.created_at ?? now, updated_at: now });
    if (!r.ok) return setErrors(r.errors);
    if (duplicate) return setErrors({ track: `This track already exists as ${duplicate.opportunity.title}.` });
    saveLead(r.lead);
    onClose();
    onSaved(r.lead.id);
  };

  return (
    <Dialog title={lead ? 'Edit lead' : 'Enter a lead'} onClose={onClose} wide>
      <p>Type in what the sponsor says. The app does not open the link or read the page, so new leads start unverified. Leave anything you are unsure of as unknown.</p>
      <form onSubmit={submit} noValidate>
        <div className="form-grid">
          <TextField label="Sponsor or program" value={form.title} error={errors.title} onChange={(v) => set('title', v)} />
          <TextField label="Track or round" value={form.track} error={errors.track} onChange={(v) => set('track', v)} />
        </div>
        <TextField label="Sponsor link" value={form.url} error={errors.url} onChange={(v) => set('url', v)} placeholder="https://" />
        {same.length > 0 && !duplicate && (
          <p className="notice">This link is already used by {same.map((t) => `${t.opportunity.title}, ${t.opportunity.track}`).join('; ')}. Continue only if this is a separate track.</p>
        )}
        <div className="form-grid">
          <SelectField label="Type" value={form.kind} onChange={(v) => set('kind', v)} options={LEAD_KINDS.map((k) => [k, kindLabel(k)] as const)} />
          <SelectField label="Route" value={form.classification} onChange={(v) => set('classification', v)}
            options={CLASSIFICATIONS.map((c) => [c, classificationLabel[c]] as const)} />
          <SelectField label="Who may apply" value={form.applicant_scope} onChange={(v) => set('applicant_scope', v)}
            options={APPLICANT_SCOPES.map((c) => [c, kindLabel(c)] as const)} />
          <SelectField label="Effort, your estimate" value={form.effort} onChange={(v) => set('effort', v)} options={EFFORT_LEVELS.map((c) => [c, kindLabel(c)] as const)} />
          <SelectField label="Deadline" value={form.deadline_precision} onChange={(v) => set('deadline_precision', v)}
            options={[['unknown', 'Unknown'], ['date_only', 'Date only'], ['timestamp', 'Date, time and timezone']]} />
          {form.deadline_precision !== 'unknown' && (
            <DateField label="Deadline date" value={form.deadline_date} error={errors.deadline_date} onChange={(v) => set('deadline_date', v ?? '')} />
          )}
          {form.deadline_precision === 'timestamp' && (
            <>
              <Field label="Deadline time" error={errors.deadline_time}>
                {(p) => <input type="time" {...p} value={form.deadline_time} onChange={(e) => set('deadline_time', e.target.value)} />}
              </Field>
              <SelectField label="Timezone" value={form.deadline_offset} error={errors.deadline_offset} onChange={(v) => set('deadline_offset', v)} options={offsets} />
            </>
          )}
        </div>
        <TextField label="Summary or pasted excerpt" hint="Kept as plain text. Nothing is extracted from it except keyword matches to projects." multiline rows={4}
          value={form.summary} error={errors.summary} onChange={(v) => set('summary', v.slice(0, 5000))} />
        <fieldset>
          <legend>Projects (up to 3; leave empty to match by keyword)</legend>
          {seed.projects.map((p) => (
            <label key={p.id} className="check">
              <input type="checkbox" checked={form.project_ids.includes(p.id)} disabled={!form.project_ids.includes(p.id) && form.project_ids.length >= 3}
                onChange={(e) => set('project_ids', e.target.checked ? [...form.project_ids, p.id] : form.project_ids.filter((x) => x !== p.id))} /> {p.name}
            </label>
          ))}
        </fieldset>
        {lead && <p className="meta">Changing the route, applicant, link or deadline clears earlier eligibility and round checks.</p>}
        {Object.keys(errors).length > 0 && <p className="error" role="alert">Nothing was saved. Fix the marked fields.</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary">Save lead</button>
        </div>
      </form>
    </Dialog>
  );
}
