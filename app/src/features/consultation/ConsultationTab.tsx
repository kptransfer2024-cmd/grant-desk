import { useStore, type TrackView } from '../../app/store';
import { DateField, TextField } from '../../components/ui';
import { formatStamp } from '../../domain/dates';
import { facultyDecisionLabel, workflowLabel } from '../../domain/labels';
import { FACULTY_DECISIONS, type DecisionState, type Question } from '../../domain/types';
import { canRecordConsultation, canRequestConsultation, defaultQuestions, logEvent, recordFacultyDecision, requestConsultation } from '../../domain/workflow';

export function ConsultationTab({ track }: { track: TrackView }) {
  const { opportunity: o, decision: d, screening: s } = track;
  const { update } = useStore();
  const c = d.consultation;
  const questions = c.questions ?? defaultQuestions(o, s);
  const patch = (p: Partial<DecisionState['consultation']>) => update(o.id, (x) => ({ ...x, consultation: { ...x.consultation, ...p } }));
  const setQuestion = (id: string, p: Partial<Question>) => patch({ questions: questions.map((q) => (q.id === id ? { ...q, ...p } : q)) });
  const log = (note: string) => update(o.id, (x, now) => logEvent(x, 'consultation', note, now));

  return (
    <>
      <p>Three questions that would change the decision. Keep answers free of confidential or personal details. This demo saves them unencrypted in your browser.</p>
      {s.route === 'closed_round' && <p className="notice">This round is closed, so the questions are about monitoring, not applying.</p>}
      <div className="actions start">
        <button type="button" className="primary" disabled={!canRequestConsultation(d)} onClick={() => update(o.id, requestConsultation)}>Mark consultation as requested</button>
        <span className="meta" role="status">{c.requested_at ? `Requested ${formatStamp(c.requested_at)}. No message was sent.` : 'This only updates the tracker. It sends nothing.'}</span>
      </div>
      <ol className="questions">
        {questions.map((q, i) => (
          <li key={q.id}>
            <TextField label={`Question ${i + 1}`} multiline value={q.prompt} onChange={(v) => setQuestion(q.id, { prompt: v })} onCommit={() => log(`Question ${i + 1} edited`)} />
            <TextField label={`Answer ${i + 1}`} multiline rows={3} value={q.answer} placeholder="Unanswered. Still counts as unknown."
              onChange={(v) => setQuestion(q.id, { answer: v })} onCommit={() => log(`Answer ${i + 1} updated`)} />
            <label className="check"><input type="checkbox" checked={q.requires_followup} onChange={(e) => setQuestion(q.id, { requires_followup: e.target.checked })} /> Needs follow-up</label>
          </li>
        ))}
      </ol>
      <h3>Decision</h3>
      <div className="form-grid">
        <TextField label="Reviewer label (optional)" hint="A role is enough, such as “faculty lead”" value={c.reviewer_label} onChange={(v) => patch({ reviewer_label: v })} />
        <DateField label="Conversation date" value={c.meeting_date} onChange={(v) => patch({ meeting_date: v })} />
      </div>
      <TextField label="Decision note" multiline value={c.decision_note} onChange={(v) => patch({ decision_note: v })} />
      <TextField label="Next step" value={d.next_action ?? o.next_action} onChange={(v) => update(o.id, (x) => ({ ...x, next_action: v }))} onCommit={() => log('Next step updated')} />
      <div className="actions start" role="group" aria-label="Record decision">
        {FACULTY_DECISIONS.map((x) => (
          <button key={x} type="button" aria-pressed={c.faculty_decision === x} disabled={!canRecordConsultation(d)} onClick={() => update(o.id, (y, now) => recordFacultyDecision(y, x, now))}>
            {facultyDecisionLabel[x]}
          </button>
        ))}
      </div>
      <p className="meta" role="status">
        {c.faculty_decision ? `${facultyDecisionLabel[c.faculty_decision]} recorded ${formatStamp(c.decision_date)}.` : 'No decision recorded.'} Workflow: {workflowLabel[d.workflow_status]}.
        {!canRecordConsultation(d) && ' This track is past consultation. Move it back to drafting in Tracking to reopen the decision.'}
      </p>
    </>
  );
}
