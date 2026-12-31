import { hrefFor } from '../../app/router';

const TODAY: [string, string][] = [
  ['Reviewed JSON', 'Public facts, sources and seven sample tracks ship with the page.'],
  ['Screening rules', 'Date and route first, then applicant, then relevance.'],
  ['Keyword matching', 'Finds claims by project and shared words, and says why.'],
  ['Consultation', 'Three editable questions and a recorded decision.'],
  ['Template draft', 'Fills a fixed template with cited claims and leaves gaps in brackets.'],
  ['Review', 'A checklist, then hold, changes or approval to keep preparing.'],
  ['Tracker', 'Owner, dates and history, saved in this browser.'],
];
const LATER: [string, string, string][] = [
  ['Collecting sources', 'A person enters links', 'Scheduled checks of permitted sources, with a person approving changes'],
  ['Parsing and deduplicating', 'Done by hand in the seed', 'Server job that proposes structured records'],
  ['Finding evidence', 'Keyword search', 'Search over approved documents, with embeddings only if they test better'],
  ['Explaining and drafting', 'Fixed rules and templates', 'Server-side language model limited to approved excerpts'],
  ['Saving work', 'One browser, manual export', 'Shared database with accounts, roles and an audit log'],
  ['Submitting', 'Not possible', 'Still done by a person'],
];

export function HowItWorksPage() {
  return (
    <div className="prose">
      <h1>How it works</h1>
      <p>Grant Desk helps a small team decide which funding leads deserve time. It separates four things that posts tend to blur: whether a call is open, whether we can apply, whether it fits, and how much work it takes.</p>

      <h2>What runs today</h2>
      <ol className="flow">{TODAY.map(([name, text]) => <li key={name}><strong>{name}</strong><span>{text}</span></li>)}</ol>
      <p>Everything runs in your browser. There is no AI model, server, account, scheduled job or shared storage.</p>

      <h2>Try it in five minutes</h2>
      <ol>
        <li>Open <a href={hrefFor('opportunities', { sel: 'O06' })}>Recoding America Fund</a> and read why the rules suggest exploring contact.</li>
        <li>In <a href={hrefFor('opportunities', { sel: 'O06', tab: 'consult' })}>the consultation</a>, edit a question, add an answer and choose Pursue.</li>
        <li>In <a href={hrefFor('opportunities', { sel: 'O06', tab: 'draft' })}>Draft and review</a>, create the draft, edit it and record a review.</li>
        <li>In <a href={hrefFor('opportunities', { sel: 'O06', tab: 'tracking' })}>Tracking</a>, set an owner and follow-up date. Reload: your work is still there.</li>
        <li>Compare it with <a href={hrefFor('opportunities', { sel: 'O05' })}>Community Tech Fund</a>, where a closed round produces only a monitoring memo.</li>
      </ol>

      <h2>The rules</h2>
      <ul>
        <li>A passed deadline beats any page that still says “open”.</li>
        <li>An award announcement or funder letter is research, not a call.</li>
        <li>Eligibility stays unverified until someone records the applicant, reason, source and date. Fit never changes it.</li>
        <li>An individual fellowship deadline is never applied to an institution.</li>
        <li>Unknown facts stay unknown. Program totals are never shown as award sizes.</li>
        <li>Your override is shown beside the rule result and cannot unlock an application draft for a closed call.</li>
      </ul>

      <h2>What could come later</h2>
      <p>A proposal, not built. Each step would need approval, access controls and a privacy review.</p>
      <table className="grid">
        <thead><tr>{['Step', 'Today', 'Possible later'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{LATER.map(([a, b, c]) => <tr key={a}><th scope="row">{a}</th><td data-label="Today">{b}</td><td data-label="Possible later">{c}</td></tr>)}</tbody>
      </table>

      <h2>Limits</h2>
      <ul>
        <li>Sponsor facts were checked on December 30, 2026 and go stale. Check the sponsor page before acting.</li>
        <li>Nothing here is legal advice, and no personal case records are used.</li>
        <li>Browser storage is not encrypted. Anyone using this browser profile can read your notes.</li>
      </ul>
    </div>
  );
}
