import type { AsOf, DeadlinePrecision } from './types';

export const SNAPSHOT_DATE = '2026-12-30';
/** Noon Pacific on the snapshot date. */
const SNAPSHOT_INSTANT = '2026-12-30T12:00:00-08:00';
/** Seed checks older than this trigger a re-verify warning in current-date mode. */
export const STALE_AFTER_DAYS = 30;

export const snapshotAsOf = (): AsOf => ({ mode: 'snapshot', date: SNAPSHOT_DATE, instant: new Date(SNAPSHOT_INSTANT) });

export function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const currentAsOf = (now: Date = new Date()): AsOf => ({ mode: 'current', date: localDate(now), instant: now });

export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** A timestamp is only valid with an explicit offset; we never guess a timezone. */
export function isIsoTimestamp(s: string): boolean {
  const m = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/.exec(s);
  return !!m && isIsoDate(m[1]!) && !Number.isNaN(new Date(s).getTime());
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function formatDate(iso: string | null): string {
  if (!iso) return 'Unknown';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m! - 1]} ${d}, ${y}`;
}

/** For moments recorded by this app: shows the viewer's calendar day, not the UTC day. */
export const formatStamp = (iso: string | null): string => (iso ? formatDate(localDate(new Date(iso))) : 'Unknown');

export interface DeadlineStatus {
  state: 'unknown' | 'upcoming' | 'due_today' | 'expired';
  days: number | null;
  /** Date, plus clock time only when the source gave one. */
  label: string;
  note: string;
}

export function deadlineStatus(deadline: string | null, precision: DeadlinePrecision, asOf: AsOf): DeadlineStatus {
  if (!deadline || precision === 'unknown') {
    return { state: 'unknown', days: null, label: 'Unknown', note: 'No deadline established by a source.' };
  }
  // The leading date is the sponsor's local date, so labels do not shift with the viewer's timezone.
  const day = deadline.slice(0, 10);
  const days = daysBetween(asOf.date, day);
  if (precision === 'timestamp') {
    const zone = /(Z|[+-]\d{2}:\d{2})$/.exec(deadline)?.[1] ?? '';
    const label = `${formatDate(day)}, ${deadline.slice(11, 16)} (UTC${zone === 'Z' ? '' : zone})`;
    const expired = asOf.instant.getTime() > new Date(deadline).getTime();
    return {
      state: expired ? 'expired' : days <= 0 ? 'due_today' : 'upcoming', days, label,
      note: expired ? 'This exact deadline has passed.' : 'Exact time stated by the source.',
    };
  }
  const state = days < 0 ? 'expired' : days === 0 ? 'due_today' : 'upcoming';
  return {
    state, days, label: formatDate(day),
    note: state === 'due_today'
      ? 'Due today, but the source gives no clock time or timezone. Check with the sponsor now.'
      : 'Date only. The source gives no clock time or timezone.',
  };
}
