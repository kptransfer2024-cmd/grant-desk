import { describe, expect, it } from 'vitest';
import { matchProjects, matchesQuery, searchEvidence } from '../src/domain/retrieval';
import { input, leadInput, opp, seed } from './helpers';

const find = (q: string) => searchEvidence(q, seed.evidence, seed.projects, seed.sources).map((h) => h.evidence);
const ids = (o: ReturnType<typeof input>) => o.evidence.map((m) => m.evidence.id);

describe('keyword search (T08)', () => {
  it.each([['notification', 'K13b'], ['notifications', 'K32'], ['employment', 'K34'], ['RJA', 'K15'], ['Tech Bono', 'K1']])('"%s" finds %s', (q, id) => {
    const hits = find(q);
    expect(hits.map((e) => e.id)).toContain(id);
    expect(hits.length).toBeLessThan(seed.evidence.length);
    expect(hits.every((e) => e.limitations && e.source_ids.length)).toBe(true);
  });
  it('returns nothing for unrelated words, and everything for an empty search', () => {
    expect(find('submarine volcano')).toEqual([]);
    expect(find('')).toHaveLength(seed.evidence.length);
    expect(matchesQuery('!!!', 'anything')).toBe(false);
  });
});

describe('matching', () => {
  it('starts from curated evidence and explains it', () => {
    const o6 = input(opp('O06'));
    expect(ids(o6)).toEqual(['K10', 'K12', 'K13b', 'K32', 'K33', 'K13a']);
    expect(o6.evidence.every((m) => m.why)).toBe(true);
  });
  it('always attaches the data warning to RJA evidence (T11)', () => {
    expect(ids(input(opp('O02')))).toContain('K16');
    expect(ids(input(opp('O06'), { selected_evidence_ids: ['K15'] }))).toEqual(['K15', 'K16']);
    expect(ids(input(opp('O06')))).not.toContain('K16');
  });
  it('drops evidence when its project is deselected, and keeps an empty choice empty', () => {
    expect(ids(input(opp('O04'), { selected_project_ids: ['PP'] }))).toEqual(['K10']);
    expect(ids(input(opp('O06'), { selected_evidence_ids: [] }))).toEqual([]);
  });
  it('matches a new lead by theme, or not at all', () => {
    expect(leadInput({ summary: 'Support for record clearance and notification by public agencies' }).projects.map((p) => p.id)).toEqual(['DJ']);
    const none = leadInput({ summary: 'Coral reef research' });
    expect(none.projects).toEqual([]);
    expect(none.evidence).toEqual([]);
    expect(none.screening.fit.level).toBe('unknown');
    expect(matchProjects('research', seed.projects)).toEqual([]);
  });
});
