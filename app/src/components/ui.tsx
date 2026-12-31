import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { formatDate } from '../domain/dates';
import { classificationLabel, eligibilityLabel, recommendationLabel } from '../domain/labels';
import { safeUrl } from '../domain/leads';
import type { Classification, EligibilityStatus, Recommendation, Source } from '../domain/types';

/* Status is always text plus a mark, never colour alone. */
type Tone = 'go' | 'check' | 'stop' | 'quiet';
const MARK: Record<Tone, string> = { go: '●', check: '◐', stop: '✕', quiet: '○' };
export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`chip chip-${tone}`}><span aria-hidden="true">{MARK[tone]}</span> {children}</span>;
}
const recTone: Record<Recommendation, Tone> = {
  prepare: 'go', explore_contact: 'go', verify: 'check', research: 'quiet', monitor: 'quiet', hold: 'check', skip: 'stop',
};
export const RecommendationChip = ({ value }: { value: Recommendation }) => <Chip tone={recTone[value]}>{recommendationLabel[value]}</Chip>;
const eligTone: Record<EligibilityStatus, Tone> = { unverified: 'check', confirmed_eligible: 'go', confirmed_ineligible: 'stop', conflicting: 'stop' };
export const EligibilityChip = ({ value }: { value: EligibilityStatus }) => <Chip tone={eligTone[value]}>{eligibilityLabel[value]}</Chip>;
const routeTone: Record<Classification, Tone> = {
  open: 'go', invitation_or_contact: 'go', interest_form: 'go', funder_signal: 'quiet', closed_round: 'stop', monitor: 'quiet', unknown: 'check',
};
export const RouteChip = ({ value }: { value: Classification }) => <Chip tone={routeTone[value]}>{classificationLabel[value]}</Chip>;

export function ExternalLink({ url, children }: { url: string; children: ReactNode }) {
  const href = safeUrl(url);
  if (!href) return <span>{children} (unsafe link removed)</span>;
  return <a href={href} target="_blank" rel="noopener noreferrer">{children}<span aria-hidden="true"> ↗</span><span className="sr-only"> (opens in a new tab)</span></a>;
}
export function SourceList({ ids, sources }: { ids: string[]; sources: Source[] }) {
  return (
    <ul className="source-list">
      {sources.filter((s) => ids.includes(s.id)).map((s) => (
        <li key={s.id}>
          <ExternalLink url={s.url}>{s.title}</ExternalLink>
          <span className="meta">
            {s.published_on ? `Published ${formatDate(s.published_on)} · ` : ''}
            {s.checked_on ? `Checked ${formatDate(s.checked_on)}` : 'Not verified'}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Field({ label, hint, error, children }: {
  label: string; hint?: string; error?: string; children: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode;
}) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(' ');
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
      {children({ id, ...(described ? { 'aria-describedby': described } : {}), ...(error ? { 'aria-invalid': true as const } : {}) })}
      {error && <p className="error" id={`${id}-err`}>{error}</p>}
    </div>
  );
}

const MAX = 20_000;
export function TextField({ label, hint, error, value, onChange, onCommit, multiline, rows = 2, placeholder }: {
  label: string; hint?: string; error?: string; value: string; onChange: (v: string) => void;
  /** Called on blur with the value at focus time, when it changed. */
  onCommit?: (before: string) => void; multiline?: boolean; rows?: number; placeholder?: string;
}) {
  const before = useRef(value);
  const shared = {
    value, placeholder, maxLength: MAX,
    onFocus: () => { before.current = value; },
    onBlur: () => { if (before.current !== value) onCommit?.(before.current); },
  };
  return (
    <Field label={label} hint={hint} error={error}>
      {(p) => multiline
        ? <textarea {...p} {...shared} rows={rows} onChange={(e) => onChange(e.target.value)} />
        : <input type="text" {...p} {...shared} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}
export function DateField({ label, hint, error, value, onChange, max }: {
  label: string; hint?: string; error?: string; value: string | null; onChange: (v: string | null) => void; max?: string;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(p) => <input type="date" {...p} value={value ?? ''} min="2000-01-01" max={max ?? '2099-12-31'} onChange={(e) => onChange(e.target.value || null)} />}
    </Field>
  );
}
export function SelectField<T extends string>({ label, hint, error, value, onChange, options }: {
  label: string; hint?: string; error?: string; value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[];
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(p) => (
        <select {...p} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        </select>
      )}
    </Field>
  );
}

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement;
    if (!el.open) el.showModal();
    return () => { el.close(); if (opener instanceof HTMLElement) opener.focus(); };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} className={wide ? 'wide' : undefined} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  );
}
export function ConfirmDialog({ title, confirmLabel, onConfirm, onClose, children, danger }: {
  title: string; confirmLabel: string; onConfirm: () => void; onClose: () => void; children: ReactNode; danger?: boolean;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      {children}
      <div className="actions">
        <button type="button" onClick={onClose}>Cancel</button>
        <button type="button" className={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</button>
      </div>
    </Dialog>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [message, setMessage] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Copied');
    } catch {
      setMessage('Copying is blocked here. Download it instead.');
    }
    window.setTimeout(() => setMessage(''), 4000);
  };
  return <><button type="button" onClick={copy}>{label}</button><span role="status" className="meta">{message}</span></>;
}
export function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Tabs<T extends string>({ label, tabs, active, onSelect, children }: {
  label: string; tabs: readonly (readonly [T, string])[]; active: T; onSelect: (t: T) => void; children: ReactNode;
}) {
  const id = useId();
  const onKey = (e: KeyboardEvent) => {
    const i = tabs.findIndex(([t]) => t === active);
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const t = tabs[(next + tabs.length) % tabs.length]![0];
    onSelect(t);
    document.getElementById(`${id}-${t}`)?.focus();
  };
  return (
    <>
      <div role="tablist" aria-label={label} className="tabs" onKeyDown={onKey}>
        {tabs.map(([t, text]) => (
          <button key={t} type="button" role="tab" id={`${id}-${t}`} aria-selected={t === active} aria-controls={`${id}-panel`}
            tabIndex={t === active ? 0 : -1} onClick={() => onSelect(t)}>{text}</button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${active}`} className="panel">{children}</div>
    </>
  );
}
