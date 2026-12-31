import type { ReactNode } from 'react';
import { formatDate } from '../domain/dates';
import type { Evidence, Project, Source } from '../domain/types';
import { Chip, SourceList } from './ui';

export const evidenceKindLabel: Record<Evidence['kind'], string> = {
  finding: 'Finding', pilot: 'Pilot result', planned: 'Plan, not a result', communication: 'Public communication', external_example: 'Outside example',
};

export function EvidenceCard({ evidence: e, projects, sources, why, action, heading: H = 'h4' }: {
  evidence: Evidence; projects: Project[]; sources: Source[]; why?: ReactNode; action?: ReactNode; heading?: 'h3' | 'h4';
}) {
  return (
    <article className="evidence" aria-label={`${e.id} ${e.title}`}>
      <header>
        <H><span className="id">{e.id}</span> {e.title}</H>
        <span className="meta">{projects.find((p) => p.id === e.project_id)?.name}</span>
      </header>
      <p>{e.claim}</p>
      <p className="limits"><strong>Limits:</strong> {e.limitations}</p>
      <p className="chips">
        <Chip tone={e.kind === 'finding' || e.kind === 'pilot' ? 'go' : 'check'}>{evidenceKindLabel[e.kind]}</Chip>
        <Chip tone={e.reuse_status === 'citable_public' ? 'go' : 'quiet'}>{e.reuse_status === 'citable_public' ? 'Citable' : 'Reference only'}</Chip>
        <span className="meta">Checked {formatDate(e.checked_on)}</span>
      </p>
      <SourceList ids={e.source_ids} sources={sources} />
      {why && <p className="meta">{why}</p>}
      {action}
    </article>
  );
}
