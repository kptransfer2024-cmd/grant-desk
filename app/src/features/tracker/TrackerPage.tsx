import { Fragment, useRef, useState } from 'react';
import { hrefFor, navigate, useRoute, withParams } from '../../app/router';
import { useStore } from '../../app/store';
import { ConfirmDialog, Dialog, RecommendationChip, download } from '../../components/ui';
import { parseImport, previewImport, toEnvelope } from '../../data/validation';
import { SNAPSHOT_DATE, localDate } from '../../domain/dates';
import { workflowLabel } from '../../domain/labels';
import { WORKFLOW_STATUSES, type LocalState } from '../../domain/types';
import { dueFlags } from '../../domain/workflow';
import { DueList, TrackingForm } from './TrackingForm';

const MAX_IMPORT_BYTES = 5_000_000;

export function TrackerPage() {
  const { tracks, state, seed, asOf, replaceState, reset } = useStore();
  const { params } = useRoute();
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, setPending] = useState<LocalState | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [resetting, setResetting] = useState(false);
  const [message, setMessage] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const status = params.get('status') ?? '';
  const due = params.get('due') === '1';

  const flags = new Map(tracks.map((t) => [t.opportunity.id, dueFlags(t.decision, asOf)]));
  const soonest = (id: string) => Math.min(...(flags.get(id) ?? []).map((f) => f.days), Infinity);
  const shown = tracks
    .filter((t) => (!status || t.decision.workflow_status === status) && (!due || flags.get(t.opportunity.id)!.length > 0))
    .sort((a, b) => { const x = soonest(a.opportunity.id); const y = soonest(b.opportunity.id); return x === y ? 0 : x - y; });

  const onFile = async (f: File | undefined) => {
    if (file.current) file.current.value = '';
    if (!f) return;
    setMessage('');
    if (f.size > MAX_IMPORT_BYTES) return setIssues(['This file is larger than 5 MB, so it is not a Grant Desk export.']);
    const r = parseImport(await f.text(), seed);
    if (r.ok) { setIssues([]); setPending(r.value); } else setIssues(r.issues);
  };
  const preview = pending && previewImport(state, pending);

  return (
    <>
      <div className="page-head">
        <h1>Tracker</h1>
        <div className="actions">
          <button type="button" onClick={() => {
            download(`grant-desk-tracker-${localDate(new Date())}.json`, JSON.stringify(toEnvelope(state, SNAPSHOT_DATE, new Date()), null, 2), 'application/json');
            setMessage('Export created. It contains your notes, so share it with care.');
          }}>Export JSON</button>
          <button type="button" onClick={() => file.current?.click()}>Import JSON</button>
          <input ref={file} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-label="Import file" onChange={(e) => void onFile(e.target.files?.[0])} />
          <button type="button" className="danger" onClick={() => setResetting(true)}>Reset sample</button>
        </div>
      </div>
      <p>Your tracking lives in this browser only. To hand it to a teammate, export it and have them import the file.</p>
      <p className="meta" role="status">{message}</p>
      {issues.length > 0 && (
        <div className="notice warn" role="alert">
          <p>Import rejected. Nothing was changed.</p>
          <ul>{issues.slice(0, 8).map((x) => <li key={x}>{x}</li>)}{issues.length > 8 && <li>And {issues.length - 8} more</li>}</ul>
        </div>
      )}
      <div className="filters">
        <label className="filter">Workflow
          <select value={status} onChange={(e) => navigate(withParams({ status: e.target.value }), true)}>
            <option value="">Any</option>
            {WORKFLOW_STATUSES.map((w) => <option key={w} value={w}>{workflowLabel[w]}</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={due} onChange={(e) => navigate(withParams({ due: e.target.checked ? '1' : null }), true)} /> Only tracks with dates set</label>
      </div>
      {shown.length === 0 ? <p className="empty">No tracks match. Set a due or follow-up date on a track to see it here.</p> : (
        <table className="grid">
          <thead><tr>{['Track', 'Workflow', 'Suggested', 'Owner', 'Next action', 'Dates', 'Sponsor deadline', ''].map((h, i) => <th key={i} scope="col">{h || <span className="sr-only">Edit</span>}</th>)}</tr></thead>
          <tbody>
            {shown.map((t) => {
              const { opportunity: o, decision: d } = t;
              const open = editing === o.id;
              return (
                <Fragment key={o.id}>
                  <tr>
                    <th scope="row"><a href={hrefFor('opportunities', { sel: o.id, tab: 'tracking' })}>{o.title}</a><span>{o.track}</span></th>
                    <td data-label="Workflow">{workflowLabel[d.workflow_status]}</td>
                    <td data-label="Suggested"><RecommendationChip value={t.screening.effective} /></td>
                    <td data-label="Owner">{d.owner || 'Unassigned'}</td>
                    <td data-label="Next action" className="next">{d.next_action ?? o.next_action}</td>
                    <td data-label="Dates">{flags.get(o.id)!.length ? <DueList track={t} /> : 'None set'}</td>
                    <td data-label="Sponsor deadline">{t.screening.deadline.label}{t.screening.deadline.state === 'expired' && <span className="meta">Passed</span>}</td>
                    <td><button type="button" className="small" aria-expanded={open} aria-label={`${open ? 'Close' : 'Edit'} ${o.title}, ${o.track}`} onClick={() => setEditing(open ? null : o.id)}>{open ? 'Close' : 'Edit'}</button></td>
                  </tr>
                  {open && <tr className="edit-row"><td colSpan={8}><TrackingForm track={t} /></td></tr>}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
      {resetting && (
        <ConfirmDialog title="Reset the sample?" confirmLabel="Delete my changes" danger onClose={() => setResetting(false)} onConfirm={() => { reset(); setEditing(null); setMessage('Reset to the original sample.'); }}>
          <p>This deletes every decision, draft, lead and source request saved in this browser. Export first if you may want them back.</p>
        </ConfirmDialog>
      )}
      {pending && preview && (
        <Dialog title="Import this file?" onClose={() => setPending(null)}>
          <p>It replaces everything you have saved in this browser. The built-in sample facts do not change.</p>
          {(['added', 'changed', 'removed'] as const).map((k) => (
            <div key={k}><strong>{preview[k].length} {k}</strong>{preview[k].length > 0 && <ul>{preview[k].slice(0, 8).map((x) => <li key={x}>{x}</li>)}{preview[k].length > 8 && <li>And {preview[k].length - 8} more</li>}</ul>}</div>
          ))}
          <div className="actions">
            <button type="button" onClick={() => setPending(null)}>Cancel</button>
            <button type="button" className="primary" onClick={() => { replaceState(pending); setPending(null); setEditing(null); setMessage('Import complete.'); }}>Replace with import</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
