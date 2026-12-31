import { useState, type FormEvent } from 'react';
import { navigate, useRoute, withParams } from '../../app/router';
import { useStore } from '../../app/store';
import { Chip, ConfirmDialog, ExternalLink, SourceList, TextField } from '../../components/ui';
import { formatDate, formatStamp } from '../../domain/dates';
import { kindLabel } from '../../domain/labels';
import { canonicalUrl, safeUrl } from '../../domain/leads';
import { matchesQuery } from '../../domain/retrieval';
import type { UserSource } from '../../domain/types';

export function SourcesPage() {
  const { seed, state, addSource, deleteSource } = useStore();
  const { params } = useRoute();
  const q = params.get('q') ?? '';
  const [form, setForm] = useState({ title: '', url: '', note: '' });
  const [errors, setErrors] = useState<{ title?: string; url?: string }>({});
  const [removing, setRemoving] = useState<UserSource | null>(null);
  const hit = seed.sources.filter((s) => matchesQuery(q, s.id, s.title, s.kind, new URL(s.url).hostname));
  const verified = hit.filter((s) => s.verification === 'verified_public');
  const pointers = hit.filter((s) => s.verification === 'unverified_pointer');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const url = safeUrl(form.url);
    const next: typeof errors = {};
    if (!form.title.trim()) next.title = 'Enter a name for this source.';
    if (!url) next.url = 'Enter a full public link starting with https:// or http://.';
    else {
      const known = [...seed.sources, ...state.user_sources].find((s) => canonicalUrl(s.url) === canonicalUrl(url));
      if (known) next.url = `Already listed as “${known.title}”.`;
    }
    setErrors(next);
    if (!url || Object.keys(next).length) return;
    addSource({ id: `US-${crypto.randomUUID()}`, title: form.title.trim().slice(0, 200), url, note: form.note.trim().slice(0, 2000), added_at: new Date().toISOString() });
    setForm({ title: '', url: '', note: '' });
  };

  return (
    <>
      <h1>Sources</h1>
      <p>Where facts come from, and what someone should re-check. The app does not visit any of these pages.</p>

      <h2>Watchlist</h2>
      <p className="meta">A proposed routine. None of it runs automatically.</p>
      <table className="grid">
        <thead><tr>{['Watch', 'Purpose', 'How', 'How often', 'Status', 'Check yourself'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{seed.watchlist.map((w) => (
          <tr key={w.id}>
            <th scope="row">{w.name}</th>
            <td data-label="Purpose">{w.purpose}</td>
            <td data-label="How">{w.method}</td>
            <td data-label="How often">{w.cadence}</td>
            <td data-label="Status">{w.implemented ? 'Connected' : <Chip tone="quiet">Planned, not connected</Chip>}</td>
            <td data-label="Check yourself"><SourceList ids={w.source_ids} sources={seed.sources} /></td>
          </tr>
        ))}</tbody>
      </table>

      <h2>Request a source</h2>
      <p className="meta">Saved in this browser as a to-do for a person. It is not fetched or verified.</p>
      <form onSubmit={submit} noValidate>
        <div className="form-grid">
          <TextField label="Source name" value={form.title} error={errors.title} onChange={(v) => setForm({ ...form, title: v })} />
          <TextField label="Source link" value={form.url} error={errors.url} placeholder="https://" onChange={(v) => setForm({ ...form, url: v })} />
          <TextField label="What to check (optional)" value={form.note} onChange={(v) => setForm({ ...form, note: v })} />
        </div>
        <button type="submit">Add request</button>
      </form>
      {state.user_sources.length > 0 && (
        <ul className="posts">
          {state.user_sources.map((s) => (
            <li key={s.id}><ExternalLink url={s.url}>{s.title}</ExternalLink><span className="meta">Not verified · added {formatStamp(s.added_at)}{s.note && ` · ${s.note}`}</span>
              <button type="button" className="small" aria-label={`Delete request ${s.title}`} onClick={() => setRemoving(s)}>Delete</button></li>
          ))}
        </ul>
      )}

      <h2>Source register</h2>
      <div className="filters" role="search" aria-label="Search sources">
        <label className="filter grow">Search sources
          <input type="search" value={q} onChange={(e) => navigate(withParams({ q: e.target.value }), true)} />
        </label>
      </div>
      <h3>Checked public sources ({verified.length})</h3>
      <table className="grid">
        <thead><tr>{['Source', 'Kind', 'Published', 'Checked'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{verified.map((s) => (
          <tr key={s.id}>
            <th scope="row"><ExternalLink url={s.url}>{s.title}</ExternalLink></th>
            <td data-label="Kind">{kindLabel(s.kind)}</td>
            <td data-label="Published">{formatDate(s.published_on)}</td>
            <td data-label="Checked">{formatDate(s.checked_on)}</td>
          </tr>
        ))}</tbody>
      </table>
      <h3>Unverified pointers ({pointers.length})</h3>
      <p className="meta">Links someone found but nobody has confirmed. They support no claim in this app.</p>
      <SourceList ids={pointers.map((s) => s.id)} sources={seed.sources} />
      {removing && (
        <ConfirmDialog title="Delete this request?" confirmLabel="Delete request" danger onClose={() => setRemoving(null)} onConfirm={() => deleteSource(removing.id)}>
          <p>{removing.title} will be removed from this browser.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
