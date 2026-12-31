import { useState } from 'react';
import { useStore, type TrackView } from '../../app/store';
import { DateField, TextField } from '../../components/ui';
import { formatDate, localDate } from '../../domain/dates';
import { workflowLabel } from '../../domain/labels';
import type { DecisionState } from '../../domain/types';
import { TRANSITIONS, dueFlags, logEvent, moveTo, recordDemoSubmission, transitionBlock } from '../../domain/workflow';

export function DueList({ track }: { track: TrackView }) {
  const flags = dueFlags(track.decision, track.asOf);
  return <>{flags.map((f) => (
    <span key={f.label} className={f.overdue ? 'due overdue' : 'due'}>
      {f.label} {formatDate(f.date)} · {f.overdue ? `overdue by ${-f.days} day${f.days === -1 ? '' : 's'}` : f.days === 0 ? 'today' : `in ${f.days} day${f.days === 1 ? '' : 's'}`}
    </span>
  ))}</>;
}

export function TrackingForm({ track, showHistory }: { track: TrackView; showHistory?: boolean }) {
  const { opportunity: o, decision: d, screening: s } = track;
  const { update } = useStore();
  const today = localDate(new Date());
  const [demoDate, setDemoDate] = useState<string | null>(today);
  const [demoRef, setDemoRef] = useState('');
  const [demoOk, setDemoOk] = useState(false);
  const patch = (p: Partial<DecisionState>) => update(o.id, (x) => ({ ...x, ...p }));
  const log = (note: string) => update(o.id, (x, now) => logEvent(x, 'tracking', note, now));
  const setDate = (key: 'internal_deadline' | 'follow_up_date', label: string) => (v: string | null) =>
    update(o.id, (x, now) => logEvent({ ...x, [key]: v }, 'tracking', `${label}: ${v ? formatDate(v) : 'cleared'}`, now));
  const moves = TRANSITIONS[d.workflow_status].map((to) => ({ to, block: transitionBlock(d, s, to) }));

  return (
    <>
      <p>Status: <strong>{workflowLabel[d.workflow_status]}</strong> <DueList track={track} /></p>
      <div className="actions start" role="group" aria-label="Move to">
        {moves.map(({ to, block }) => (
          <button key={to} type="button" disabled={block !== null} onClick={() => update(o.id, (x, now) => moveTo(x, s, to, now))}>{workflowLabel[to]}</button>
        ))}
      </div>
      {moves.filter((m) => m.block).map((m) => <p key={m.to} className="meta">{workflowLabel[m.to]} unavailable: {m.block}</p>)}
      <div className="form-grid">
        <TextField label="Owner" hint="A name or role. Unassigned if empty" value={d.owner} onChange={(v) => patch({ owner: v })} onCommit={() => log('Owner updated')} />
        <DateField label="Internal due date" hint={`Sponsor deadline: ${s.deadline.label}`} value={d.internal_deadline} onChange={setDate('internal_deadline', 'Internal due date')} />
        <DateField label="Follow-up date" hint="A reminder shown here. Nothing is sent" value={d.follow_up_date} onChange={setDate('follow_up_date', 'Follow-up date')} />
      </div>
      <TextField label="Next action" value={d.next_action ?? o.next_action} onChange={(v) => patch({ next_action: v })} onCommit={() => log('Next action updated')} />
      <TextField label="Notes" multiline rows={3} value={d.notes} onChange={(v) => patch({ notes: v })} onCommit={() => log('Notes updated')} />

      {d.workflow_status === 'ready_for_manual_submission' && (
        <fieldset>
          <legend>Record a demo submission</legend>
          <p>Grant Desk cannot submit anything. This only marks a demo record as submitted by a person elsewhere.</p>
          <div className="form-grid">
            <DateField label="Date" max={today} value={demoDate} onChange={setDemoDate} />
            <TextField label="Reference (optional)" value={demoRef} onChange={setDemoRef} />
          </div>
          <label className="check"><input type="checkbox" checked={demoOk} onChange={(e) => setDemoOk(e.target.checked)} /> I understand this is a demo record</label>
          <button type="button" disabled={!demoOk || !demoDate || demoDate > today || transitionReady(track) !== null}
            onClick={() => demoDate && update(o.id, (x, now) => recordDemoSubmission(x, s, demoDate, demoRef, now))}>Record demo submission</button>
          {transitionReady(track) && <p className="error">{transitionReady(track)}</p>}
        </fieldset>
      )}
      {d.submission && (
        <>
          <p>Demo submission recorded for {formatDate(d.submission.recorded_on)}{d.submission.reference ? `, reference ${d.submission.reference}` : ''}. Nothing was sent by this app.</p>
          <TextField label="Outcome" value={d.submission.outcome} onCommit={() => log('Outcome updated')}
            onChange={(v) => update(o.id, (x) => (x.submission ? { ...x, submission: { ...x.submission, outcome: v } } : x))} />
        </>
      )}
      {showHistory && (
        <>
          <h3>History</h3>
          {d.events.length === 0 ? <p className="empty">No activity yet.</p> : (
            <ol className="events">
              {d.events.toReversed().map((e, i) => <li key={`${e.at}-${i}`}><time dateTime={e.at}>{new Date(e.at).toLocaleString()}</time> {e.note}</li>)}
            </ol>
          )}
        </>
      )}
    </>
  );
}

/** Facts can change after a track is marked ready, so check them again at the moment of recording. */
const transitionReady = (t: TrackView): string | null =>
  transitionBlock({ ...t.decision, workflow_status: 'approved_for_preparation' }, t.screening, 'ready_for_manual_submission');
