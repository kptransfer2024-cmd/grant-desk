import type { LoadResult, StateRepository } from '../adapters/contracts';
import type { LocalState, Seed } from '../domain/types';
import { SCHEMA_VERSION, parseLocalState } from './validation';

export const STORAGE_KEY = `grant-desk:v${SCHEMA_VERSION}:state`;
export const BACKUP_KEY = `grant-desk:v${SCHEMA_VERSION}:unreadable-backup`;

export const emptyState = (): LocalState => ({ user_records: [], user_sources: [], decision_state: {} });

export class BrowserLocalStateRepository implements StateRepository {
  private readonly seed: Seed;
  private readonly getStorage: () => Storage;
  constructor(seed: Seed, getStorage: () => Storage = () => window.localStorage) {
    this.seed = seed;
    this.getStorage = getStorage;
  }

  load(): LoadResult {
    let raw: string | null;
    let storage: Storage;
    try {
      storage = this.getStorage();
      raw = storage.getItem(STORAGE_KEY);
      // Reading can work while writing is blocked, so test a write too.
      storage.setItem('grant-desk:probe', '1');
      storage.removeItem('grant-desk:probe');
    } catch {
      return { state: emptyState(), warning: 'This browser is blocking storage. Changes last only until you close this tab. Export to keep them.' };
    }
    if (raw === null) return { state: emptyState(), warning: null };
    const parsed = this.parse(raw);
    if (parsed) return { state: parsed, warning: null };
    let kept = true;
    try { storage.setItem(BACKUP_KEY, raw); } catch { kept = false; }
    return {
      state: emptyState(),
      warning: `Saved changes could not be read, so the original sample is showing.${kept ? ` The unreadable copy is kept in this browser under "${BACKUP_KEY}".` : ''}`,
    };
  }

  parse(raw: string): LocalState | null {
    try {
      const r = parseLocalState(JSON.parse(raw), this.seed);
      return r.ok ? r.value : null;
    } catch {
      return null;
    }
  }

  save(state: LocalState): string | null {
    try {
      this.getStorage().setItem(STORAGE_KEY, JSON.stringify(state));
      return null;
    } catch {
      return 'Changes could not be saved in this browser (storage is full or blocked). Export now to keep them.';
    }
  }

  clear(): string | null {
    try {
      this.getStorage().removeItem(STORAGE_KEY);
      this.getStorage().removeItem(BACKUP_KEY);
      return null;
    } catch {
      return 'Saved changes could not be cleared from browser storage.';
    }
  }
}
