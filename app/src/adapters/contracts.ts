/**
 * Seams for later phases. Each interface has exactly one working implementation today, and all of them run
 * locally. Nothing here calls a network service. See docs/DESIGN_NOTES.md for what P1 would replace.
 */
import type { DraftInput, GeneratedDraft } from '../domain/drafting';
import { generateDraft } from '../domain/drafting';
import { matchEvidence, type MatchResult } from '../domain/retrieval';
import type { Evidence, LocalState, Opportunity, Project, Seed } from '../domain/types';

export interface SourceCollector {
  collect(): Seed;
}
export interface EvidenceRetriever {
  match(o: Opportunity, choice: { projectIds: string[] | null; evidenceIds: string[] | null }): MatchResult;
}
export interface DraftGenerator {
  generate(input: DraftInput): GeneratedDraft;
}
export interface LoadResult {
  state: LocalState;
  warning: string | null;
}
export interface StateRepository {
  load(): LoadResult;
  /** Returns a message when saving failed, otherwise null. */
  save(state: LocalState): string | null;
  clear(): string | null;
}

export class KeywordEvidenceRetriever implements EvidenceRetriever {
  private readonly evidence: Evidence[];
  private readonly projects: Project[];
  constructor(evidence: Evidence[], projects: Project[]) {
    this.evidence = evidence;
    this.projects = projects;
  }
  match(o: Opportunity, choice: { projectIds: string[] | null; evidenceIds: string[] | null }): MatchResult {
    return matchEvidence(o, choice, this.evidence, this.projects);
  }
}

export class TemplateDraftGenerator implements DraftGenerator {
  generate(input: DraftInput): GeneratedDraft {
    return generateDraft(input);
  }
}
