import { describe, expect, it } from 'vitest';
import { currentAsOf, deadlineStatus, isIsoDate, isIsoTimestamp, snapshotAsOf } from '../src/domain/dates';
import { applicantScope } from '../src/domain/screening';
import { eligible, input, leadInput, opp, roundOk } from './helpers';

describe('seven seed tracks at the snapshot (T01-T07)', () => {
  it.each([
    ['O01', 'open', 'verify'], ['O02', 'interest_form', 'explore_contact'], ['O03', 'monitor', 'monitor'], ['O04', 'funder_signal', 'research'],
    ['O05', 'closed_round', 'monitor'], ['O06', 'invitation_or_contact', 'explore_contact'], ['O07', 'closed_round', 'monitor'],
  ])('%s is %s, so %s', (id, route, rec) => {
    const s = input(opp(id)).screening;
    expect([s.route, s.suggested]).toEqual([route, rec]);
    // The rules agree with the seed analyst, without reading the seed's own suggestion.
    expect(opp(id).recommendation!.replace('_individual', '')).toBe(rec);
  });
  it('keeps the individual deadline out of the host and grant tracks', () => {
    expect(input(opp('O01')).screening.deadline.label).toBe('Jan 6, 2027, 23:59 (UTC-08:00)');
    expect(applicantScope(opp('O01'))).toBe('individual');
    for (const id of ['O02', 'O03']) expect(input(opp(id)).screening.deadline.state).toBe('unknown');
  });
  it('closes O01 one minute after its exact deadline, wherever the viewer is', () => {
    const at = (iso: string) => input(opp('O01'), {}, currentAsOf(new Date(iso))).screening;
    expect(at('2027-01-07T07:58:00Z').route).toBe('open');
    const after = at('2027-01-07T08:00:00Z');
    expect([after.route, after.suggested]).toEqual(['closed_round', 'monitor']);
    expect(after.conflicts[0]).toMatch(/deadline has passed/);
  });
  it('lets an explicit passed date beat an "open" label (T07)', () => {
    const s = input({ ...opp('O07'), classification: 'open' }).screening;
    expect([s.route, s.suggested]).toEqual(['closed_round', 'monitor']);
  });
  it('never assumes eligibility', () => {
    for (const o of ['O01', 'O02', 'O03', 'O04', 'O05', 'O06', 'O07']) expect(input(opp(o)).decision.applicant_status).toBe('unverified');
  });
});

describe('rules for other leads', () => {
  it('holds a typed-in open call at verify until round and applicant are confirmed', () => {
    expect(leadInput().screening.suggested).toBe('verify');
    expect(leadInput({}, eligible).screening.suggested).toBe('verify');
    expect(leadInput({ project_ids: ['DJ'] }, roundOk).screening.suggested).toBe('verify');
    expect(leadInput({ project_ids: ['DJ'] }, { ...eligible, ...roundOk }).screening.suggested).toBe('prepare');
  });
  it('separates fit from eligibility', () => {
    const strong = { fit_override: 'strong' as const, fit_reason: 'x' };
    expect(leadInput({}, { ...roundOk, ...strong }).screening.suggested).toBe('verify');
    expect(leadInput({}, { ...roundOk, ...strong, applicant_status: 'confirmed_ineligible' }).screening.suggested).toBe('skip');
    expect(leadInput({}, { ...roundOk, ...eligible, fit_override: 'weak', fit_reason: 'x' }).screening.suggested).toBe('hold');
    expect(leadInput({}, { ...roundOk, ...eligible }).screening.suggested).toBe('verify');
  });
  it('flags conflicts and does not let a reviewer mark reopen an expired date', () => {
    const s = leadInput({ deadline: '2026-01-01' }, roundOk).screening;
    expect(s.route).toBe('closed_round');
    expect(s.conflicts).toHaveLength(2);
    expect(leadInput({}, { applicant_status: 'conflicting' }).screening.suggested).toBe('verify');
  });
  it('keeps the rule result visible beside an override', () => {
    const s = input(opp('O05'), { recommendation_override: 'prepare', override_reason: 'x' }).screening;
    expect([s.suggested, s.effective, s.route]).toEqual(['monitor', 'prepare', 'closed_round']);
  });
  it('warns about old checks only in current-date mode', () => {
    expect(input(opp('O06')).screening.staleWarning).toBeNull();
    expect(input(opp('O06'), {}, currentAsOf(new Date(2027, 2, 1))).screening.staleWarning).toMatch(/Re-verify/);
  });
});

describe('dates', () => {
  it('compares date-only deadlines by day and never invents a time', () => {
    const on = (d: string) => deadlineStatus(d, 'date_only', snapshotAsOf());
    expect(on('2026-12-29').state).toBe('expired');
    expect(on('2026-12-30')).toMatchObject({ state: 'due_today', label: 'Dec 30, 2026' });
    expect(on('2026-12-31')).toMatchObject({ state: 'upcoming', days: 1 });
  });
  it('rejects impossible dates and timestamps without an offset', () => {
    expect(['2026-02-30', '2026-13-01', '26-1-1', ''].some(isIsoDate)).toBe(false);
    expect(isIsoTimestamp('2027-01-06T23:59:00')).toBe(false);
    expect(isIsoTimestamp('2027-02-30T10:00:00Z')).toBe(false);
    expect(isIsoTimestamp('2027-01-06T23:59:00-08:00')).toBe(true);
  });
});
