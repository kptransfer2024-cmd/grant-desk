import { useEffect, useRef, useState } from 'react';
import { navigate, useRoute, withParams } from '../../app/router';
import { useStore, type TrackView } from '../../app/store';
import { ConfirmDialog, RouteChip, SourceList, Tabs } from '../../components/ui';
import { kindLabel } from '../../domain/labels';
import { ConsultationTab } from '../consultation/ConsultationTab';
import { DraftReviewTab } from '../review/DraftReviewTab';
import { TrackingForm } from '../tracker/TrackingForm';
import { BriefTab } from './BriefTab';
import { LeadDialog } from './LeadDialog';

const TABS = [['brief', 'Brief'], ['consult', '5-min consultation'], ['draft', 'Draft and review'], ['tracking', 'Tracking']] as const;
type Tab = (typeof TABS)[number][0];

export function TrackDetail({ track }: { track: TrackView }) {
  const { opportunity: o, screening: s, isUserLead } = track;
  const { state, sources, deleteLead } = useStore();
  const { params } = useRoute();
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const tab: Tab = TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'brief';
  const lead = state.user_records.find((l) => l.id === o.id);

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  return (
    <article className="detail" aria-labelledby="track-title">
      <a className="back" href={withParams({ sel: null, tab: null })}>← All tracks</a>
      <h2 id="track-title" ref={heading} tabIndex={-1}>{o.title} <span>{o.track}</span></h2>
      <p className="chips">
        <RouteChip value={s.route} /><span className="meta">{kindLabel(o.kind)}</span>
        {isUserLead && <span className="meta">Entered by you, saved only in this browser</span>}
      </p>
      <SourceList ids={o.source_ids} sources={sources} />
      {isUserLead && lead && (
        <p className="actions start">
          <button type="button" onClick={() => setDialog('edit')}>Edit lead</button>
          <button type="button" className="danger" onClick={() => setDialog('delete')}>Delete lead</button>
        </p>
      )}
      {s.staleWarning && <p className="notice warn">{s.staleWarning}</p>}
      {s.conflicts.map((c) => <p key={c} className="notice warn">{c}</p>)}
      <Tabs label="Track sections" tabs={TABS} active={tab} onSelect={(t) => navigate(withParams({ tab: t }), true)}>
        {tab === 'brief' && <BriefTab track={track} />}
        {tab === 'consult' && <ConsultationTab track={track} />}
        {tab === 'draft' && <DraftReviewTab track={track} />}
        {tab === 'tracking' && <TrackingForm track={track} showHistory />}
      </Tabs>
      {dialog === 'edit' && <LeadDialog lead={lead} onClose={() => setDialog(null)} onSaved={() => undefined} />}
      {dialog === 'delete' && (
        <ConfirmDialog title="Delete this lead?" confirmLabel="Delete lead" danger onClose={() => setDialog(null)}
          onConfirm={() => { navigate(withParams({ sel: null, tab: null }), true); deleteLead(o.id); }}>
          <p>{o.title}, {o.track}, and its questions, draft and tracking notes will be removed from this browser. This cannot be undone.</p>
        </ConfirmDialog>
      )}
    </article>
  );
}
