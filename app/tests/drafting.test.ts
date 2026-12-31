import { describe, expect, it } from 'vitest';
import { briefMarkdown } from '../src/domain/brief';
import { currentAsOf } from '../src/domain/dates';
import { draftInputsKey, generateDraft } from '../src/domain/drafting';
import type { DecisionState } from '../src/domain/types';
import { emptyDecision } from '../src/domain/workflow';
import { eligible, input, leadInput, opp, roundOk, seed } from './helpers';

const consult = (p: Partial<DecisionState['consultation']>) => ({ consultation: { ...emptyDecision().consultation, ...p } });

describe('template choice (T16)', () => {
  it.each([
    ['O01', 'fellowship_checklist'], ['O02', 'host_brief'], ['O03', 'monitoring_memo'], ['O04', 'monitoring_memo'], ['O05', 'monitoring_memo'],
    ['O06', 'intro'], ['O07', 'monitoring_memo'],
  ])('%s gets a %s', (id, type) => expect(generateDraft(input(opp(id))).type).toBe(type));

  it('writes a proposal outline only for a verified, eligible, relevant open call', () => {
    expect(generateDraft(leadInput()).type).toBe('verification_memo');
    expect(generateDraft(leadInput({ project_ids: ['DJ'] }, { ...eligible, ...roundOk })).type).toBe('grant_outline');
  });
  it('cannot be unlocked by an override, but can be stopped by one', () => {
    expect(generateDraft(input(opp('O05'), { recommendation_override: 'prepare', override_reason: 'x' })).type).toBe('monitoring_memo');
    expect(generateDraft(input(opp('O06'), { recommendation_override: 'hold', override_reason: 'Waiting' })).type).toBe('monitoring_memo');
    expect(generateDraft(input(opp('O06'), consult({ faculty_decision: 'decline' }))).type).toBe('monitoring_memo');
  });
  it('turns the fellowship checklist into a memo after its deadline', () => {
    expect(generateDraft(input(opp('O01'), {}, currentAsOf(new Date('2027-02-01T12:00:00Z')))).type).toBe('monitoring_memo');
  });
});

describe('draft content', () => {
  const o6 = generateDraft(input(opp('O06')));
  it('keeps denominators, limits and citations (T09)', () => {
    expect(o6.text).toContain('42% of the 50 non-bouncing emails received a response. [K13b]');
    expect(o6.text).toContain('Denominator is 50, not 63');
    expect(o6.text).toContain('Small selected sample');
    expect(generateDraft(input(opp('O06'), { selected_evidence_ids: ['K13b'] })).text).toContain('Small selected sample');
    expect(o6.text).toContain('Template draft · internal preview');
    expect(o6.text).toContain('[Confirm legal entity and eligibility]');
    expect(o6.text).not.toMatch(/\bAI[- ]generated|language model/i);
  });
  it('lists the planned trial as a plan, never as evidence (T10)', () => {
    const [before, after] = o6.text.split('## Context and plans, not results') as [string, string];
    expect(before).not.toContain('38,000');
    expect(after).toContain('38,000');
    expect(after).toContain('Planned enrollment, not achieved sample size');
  });
  it('limits the 57% figure to respondents', () => {
    const t = generateDraft(input(opp('O06'), { selected_evidence_ids: ['K13a', 'K13c'] })).text;
    expect(t).toContain('57% of responding recipients');
    expect(t).toContain('Share of respondents');
    expect(t).toContain('covered 63 people');
    // The seeded paragraph cites K10 and K13b, so it must go once they are deselected.
    expect(t).not.toContain('[K13b]');
  });
  it('carries the RJA warning (T11)', () => expect(generateDraft(input(opp('O02'))).text).toContain('June 2026 notice of missing Los Angeles court updates'));
  it('cites only records and sources that exist', () => {
    for (const o of seed.opportunities) {
      const { text } = generateDraft(input(o));
      for (const [, id] of text.matchAll(/\[(K\d+[a-z]?)\]/g)) expect(seed.evidence.some((e) => e.id === id)).toBe(true);
      for (const [url] of text.matchAll(/https?:\/\/[^\s)]+/g)) expect(seed.sources.some((s) => s.url === url)).toBe(true);
    }
  });
  it('scopes program totals (T03, T05)', () => {
    expect(generateDraft(input(opp('O03'))).text).toContain('$100,000,000 is a program-level figure');
    const brief = briefMarkdown(input(opp('O05')));
    expect(brief).toContain('Award amount: unknown');
    expect(brief).toContain('Past awards to others: $800,000 across 4 projects');
  });
  it('uses consultation answers and marks itself out of date when they change', () => {
    const questions = [{ id: 'Q1', prompt: 'Which workflow?', answer: 'The email follow-up step', requires_followup: true }];
    const i = input(opp('O06'), consult({ questions, faculty_decision: 'pursue' }));
    expect(generateDraft(i).text).toContain('The email follow-up step [Needs follow-up]');
    expect(draftInputsKey(i)).not.toBe(draftInputsKey(input(opp('O06'))));
  });
});

it('brief contains every required field (FR-06)', () => {
  const b = briefMarkdown(input(opp('O06')));
  for (const s of ['Suggested decision', 'Next action', 'Owner', 'Deadline: Unknown', 'Funder accepts', 'Our applicant', 'Fit', 'Workload', 'Evidence and limits', 'Still unknown', 'recodingamerica.org']) {
    expect(b).toContain(s);
  }
});
