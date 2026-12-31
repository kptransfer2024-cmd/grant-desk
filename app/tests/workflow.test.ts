import { describe, expect, it } from 'vitest';
import { snapshotAsOf } from '../src/domain/dates';
import { generateDraft } from '../src/domain/drafting';
import type { DecisionState, Draft } from '../src/domain/types';
import {
  TRANSITIONS, assessmentErrors, defaultQuestions, dueFlags, emptyDecision, moveTo, recordDemoSubmission, recordFacultyDecision, recordReview,
  requestConsultation, reviewBlock, transitionBlock,
} from '../src/domain/workflow';
import { NOW, eligible, input, leadInput, opp, roundOk } from './helpers';

const LATER = new Date(NOW.getTime() + 60_000);
const withDraft = (i: ReturnType<typeof input>, d: DecisionState): DecisionState => {
  const g = generateDraft(i);
  const draft: Draft = { ...g, version: 1, updated_at: NOW.toISOString(), is_template: true, inputs_key: '', history: [] };
  return { ...d, draft };
};

describe('consultation (T15)', () => {
  it('offers three seeded questions, or a template for new leads', () => {
    expect(defaultQuestions(opp('O06'), input(opp('O06')).screening).map((q) => q.prompt)).toEqual(opp('O06').questions);
    const i = leadInput();
    const q = defaultQuestions(i.opportunity, i.screening);
    expect(q).toHaveLength(3);
    expect(q[2]!.prompt).toMatch(/funding/);
    const closed = leadInput({ deadline: '2026-01-01' });
    expect(defaultQuestions(closed.opportunity, closed.screening)[0]!.prompt).toMatch(/monitoring/);
  });
  it('records requests and decisions with history', () => {
    let d = requestConsultation(emptyDecision(), NOW);
    expect(d.workflow_status).toBe('consultation_requested');
    d = recordFacultyDecision(d, 'pursue', NOW);
    expect(d.workflow_status).toBe('consultation_complete');
    expect(recordFacultyDecision(d, 'hold', NOW).workflow_status).toBe('on_hold');
    expect(d.events).toHaveLength(2);
    expect(d.events[0]!.note).toMatch(/No message was sent/);
  });
});

describe('review and submission (T17)', () => {
  it('blocks approval without a draft, for memos, and for closed rounds', () => {
    const o6 = input(opp('O06'));
    expect(reviewBlock(o6.decision, o6.screening, 'approve_preparation')).toMatch(/Generate a draft/);
    const o5 = input(opp('O05'));
    expect(reviewBlock(withDraft(o5, o5.decision), o5.screening, 'approve_preparation')).toMatch(/closed/);
    const l = leadInput();
    expect(reviewBlock(withDraft(l, l.decision), l.screening, 'approve_preparation')).toMatch(/memo/);
  });
  it('records open checks with an approval, which is not a submission', () => {
    const i = input(opp('O06'));
    let d = withDraft(i, i.decision);
    expect(reviewBlock(d, i.screening, 'approve_preparation')).toMatch(/Add a comment/);
    d = recordReview({ ...d, review: { ...d.review, checked: ['sources'], comments: 'Ask about partner' } }, i.screening, 'approve_preparation', LATER);
    expect(d.workflow_status).toBe('approved_for_preparation');
    expect(d.review.missing_items).toHaveLength(6);
    expect(d.submission).toBeNull();
    expect(transitionBlock(d, i.screening, 'ready_for_manual_submission')).toMatch(/no confirmed open application route/);
  });
  it('allows a demo submission record only after every gate, and rechecks at the end', () => {
    const i = leadInput({ project_ids: ['DJ'] }, { ...eligible, ...roundOk });
    let d = withDraft(i, i.decision);
    d = recordReview({ ...d, review: { ...d.review, comments: 'ok' } }, i.screening, 'approve_preparation', LATER);
    const edited = { ...d, draft: { ...d.draft!, updated_at: new Date(LATER.getTime() + 1).toISOString() } };
    expect(transitionBlock(edited, i.screening, 'ready_for_manual_submission')).toMatch(/changed after/);
    d = moveTo(d, i.screening, 'ready_for_manual_submission', LATER);
    expect(() => recordDemoSubmission({ ...d, applicant_status: 'unverified' }, i.screening, '2026-12-30', '', LATER)).toThrow(/eligible/);
    expect(recordDemoSubmission(d, i.screening, '2026-12-30', '', LATER).events.at(-1)!.note).toMatch(/sent nothing/);
    expect(() => recordDemoSubmission(emptyDecision(), i.screening, '2026-12-30', '', LATER)).toThrow();
  });
  it('never offers submission as a plain status move', () => {
    expect(Object.values(TRANSITIONS).flat()).not.toContain('submitted_manually');
  });
});

it('requires who, why, where and when for a confirmation', () => {
  const blank = emptyDecision();
  expect(assessmentErrors({ ...blank, applicant_status: 'confirmed_eligible' }, '2026-12-30')).toHaveLength(4);
  expect(assessmentErrors({ ...blank, round_status: 'confirmed_current' }, '2026-12-30')).toHaveLength(2);
  expect(assessmentErrors({ ...blank, ...eligible, eligibility_checked_on: '2027-01-01' }, '2026-12-30')).toEqual(['A check date cannot be in the future.']);
});

it('flags overdue dates against the chosen date, and not for finished tracks', () => {
  const d = { ...emptyDecision(), follow_up_date: '2026-12-29', internal_deadline: '2027-01-02' };
  expect(dueFlags(d, snapshotAsOf()).map((f) => [f.days, f.overdue])).toEqual([[3, false], [-1, true]]);
  expect(dueFlags({ ...d, workflow_status: 'declined' }, snapshotAsOf())).toEqual([]);
});
