import { describe, expect, it } from 'vitest';
import { BACKUP_KEY, BrowserLocalStateRepository, STORAGE_KEY, emptyState } from '../src/data/localStateRepository';
import { parseImport, parseLocalState, parseSeed, previewImport, toEnvelope, validateLead, type LeadForm } from '../src/data/validation';
import { canonicalUrl, factsChanged, safeUrl } from '../src/domain/leads';
import type { LocalState } from '../src/domain/types';
import { emptyDecision } from '../src/domain/workflow';
import { NOW, eligible, lead, seed } from './helpers';

const clone = <T>(x: T): T => structuredClone(x);

describe('seed integrity (T12, T21)', () => {
  it('has the expected base records', () => {
    expect([seed.opportunities, seed.evidence, seed.projects, seed.posts].map((x) => x.length)).toEqual([7, 19, 4, 4]);
    expect(new Set(seed.posts.map((p) => p.canonical_group)).size).toBe(4);
    expect(seed.posts.filter((p) => p.source_ids.length === 2)).toHaveLength(2);
    expect(seed.watchlist.every((w) => !w.implemented)).toBe(true);
    expect(seed.opportunities.every((o) => o.individual_award_amount_usd === null && o.owner === null)).toBe(true);
  });
  it('rejects broken references, duplicate IDs, unsafe links and citable claims on unverified sources', () => {
    const cases: ((s: typeof seed) => void)[] = [
      (s) => { s.opportunities[0]!.evidence_ids.push('K999'); },
      (s) => { s.sources.push(s.sources[0]!); },
      (s) => { s.sources[0]!.url = 'javascript:alert(1)'; },
      (s) => { s.evidence[0]!.source_ids = ['SS']; },
      (s) => { s.opportunities[1]!.deadline = '2027-01-06'; },
    ];
    for (const breakIt of cases) {
      const s = clone(seed);
      breakIt(s);
      expect(() => parseSeed(s)).toThrow(/Seed data is invalid/);
    }
  });
});

describe('links (T14)', () => {
  it('accepts only plain web links', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'ftp://a.org', 'https://user:pw@a.org', 'example.org', 'https://localhost', 'https://', 'https://a b.org', '']) {
      expect(safeUrl(bad), bad).toBeNull();
    }
    expect(safeUrl(' https://example.org/x?id=2 ')).toBe('https://example.org/x?id=2');
  });
  it('ignores tracking parameters but not meaningful ones', () => {
    expect(canonicalUrl('https://www.a.org/x/?utm_source=q&id=2#top')).toBe('a.org/x?id=2');
    expect(canonicalUrl('https://a.org/x?id=1')).not.toBe(canonicalUrl('https://a.org/x?id=2'));
  });
});

describe('lead form (T13, T14)', () => {
  const form: LeadForm = {
    title: 'A', track: 'B', url: 'https://example.org', kind: 'unknown', classification: 'unknown', applicant_scope: 'unknown', deadline_precision: 'unknown',
    deadline_date: '', deadline_time: '', deadline_offset: '', effort: 'unknown', summary: '', project_ids: [],
  };
  const meta = { id: 'U-abcd', created_at: NOW.toISOString(), updated_at: NOW.toISOString() };
  const errors = (p: Partial<LeadForm>) => { const r = validateLead({ ...form, ...p }, meta); return r.ok ? [] : Object.keys(r.errors); };
  it('keeps an unknown deadline unknown', () => {
    const r = validateLead(form, meta);
    expect(r.ok && r.lead.deadline).toBeNull();
  });
  it('explains what is wrong', () => {
    expect(errors({ title: ' ', track: '', url: 'javascript:x' })).toEqual(['title', 'track', 'url']);
    expect(errors({ deadline_precision: 'date_only', deadline_date: '2027-02-30' })).toEqual(['deadline_date']);
    expect(errors({ deadline_precision: 'timestamp', deadline_date: '2027-02-03', deadline_time: '10:00' })).toEqual(['deadline_offset']);
    expect(errors({ deadline_precision: 'timestamp', deadline_date: '2027-02-03', deadline_time: '10:00', deadline_offset: '-08:00' })).toEqual([]);
  });
  it('knows which edits void earlier checks', () => {
    expect(factsChanged(lead(), lead({ summary: 'new' }))).toBe(false);
    expect(factsChanged(lead(), lead({ deadline: null, deadline_precision: 'unknown' }))).toBe(true);
  });
});

const sample = (): LocalState => ({
  user_records: [lead()], user_sources: [{ id: 'US-abcd', title: 'S', url: 'https://example.org/s', note: '', added_at: NOW.toISOString() }],
  decision_state: { O06: { ...emptyDecision(), owner: 'RA' }, 'U-test-0001': { ...emptyDecision(), ...eligible } },
});

describe('export and import (T18)', () => {
  const text = (edit: (e: ReturnType<typeof toEnvelope>) => void = () => undefined) => {
    const e = clone(toEnvelope(sample(), '2026-12-30', NOW));
    edit(e);
    return JSON.stringify(e);
  };
  const issues = (json: string) => { const r = parseImport(json, seed); return r.ok ? [] : r.issues; };
  it('round-trips', () => expect(parseImport(text(), seed)).toEqual({ ok: true, value: sample() }));
  it.each<[string, string, RegExp]>([
    ['bad JSON', '{', /not valid JSON/],
    ['wrong version', text((e) => { (e as { schema_version: number }).schema_version = 99; }), /not supported/],
    ['duplicate IDs', text((e) => { e.user_records.push(e.user_records[0]!); }), /duplicate ID/],
    ['seed ID reuse', text((e) => { e.user_records[0]!.id = 'O06'; }), /user lead ID/],
    ['unknown track', text((e) => { e.decision_state.O99 = emptyDecision(); }), /unknown opportunity/],
    ['unknown evidence', text((e) => { e.decision_state.O06!.selected_evidence_ids = ['K0']; }), /unknown reference/],
    ['unsafe link', text((e) => { e.user_records[0]!.url = 'javascript:alert(1)'; }), /http/],
    ['bare confirmation', text((e) => { e.decision_state.O06!.applicant_status = 'confirmed_eligible'; }), /confirmed status needs/],
    ['fake submission', text((e) => { e.decision_state.O06!.workflow_status = 'submitted_manually'; }), /submission needs/],
    ['extra fields', text((e) => { Object.assign(e, { opportunities: [] }); }), /[Uu]nrecognized/],
  ])('rejects %s', (_n, json, expected) => expect(issues(json).join()).toMatch(expected));
  it('previews changes', () => {
    const next = sample();
    next.decision_state.O06!.owner = 'Other';
    next.user_sources = [];
    const p = previewImport(sample(), next);
    expect([p.added.length, p.changed, p.removed.length]).toEqual([0, ['Decisions for O06'], 1]);
  });
});

describe('browser storage (T22)', () => {
  function fake(broken = false) {
    const m = new Map<string, string>();
    const fail = () => { throw new DOMException('denied', 'SecurityError'); };
    const s = {
      getItem: (k: string) => (broken ? fail() : m.get(k) ?? null), setItem: (k: string, v: string) => { if (broken) fail(); m.set(k, v); },
      removeItem: (k: string) => { m.delete(k); }, clear: () => m.clear(), key: () => null, length: 0,
    };
    return { m, repo: new BrowserLocalStateRepository(seed, () => s as Storage) };
  }
  it('saves, loads and clears', () => {
    const { repo } = fake();
    expect(repo.save(sample())).toBeNull();
    expect(repo.load()).toEqual({ state: sample(), warning: null });
    repo.clear();
    expect(repo.load().state).toEqual(emptyState());
  });
  it('keeps unreadable data as a backup and says so', () => {
    const { m, repo } = fake();
    m.set(STORAGE_KEY, '{"broken":');
    expect(repo.load().warning).toMatch(/could not be read/);
    expect(m.get(BACKUP_KEY)).toBe('{"broken":');
  });
  it('still works when storage is blocked', () => {
    const { repo } = fake(true);
    expect(repo.load()).toMatchObject({ state: emptyState(), warning: expect.stringMatching(/blocking storage/) });
    expect(repo.save(emptyState())).toMatch(/could not be saved/);
  });
  it('accepts a fresh decision record', () => expect(parseLocalState({ ...emptyState(), decision_state: { O01: emptyDecision() } }, seed).ok).toBe(true));
});
