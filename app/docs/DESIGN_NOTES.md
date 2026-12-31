# Design notes

## Decisions

| Decision | Why |
|---|---|
| One record per funding track, not per funder | An individual fellowship, a host interest form and a grant from one sponsor have different applicants and deadlines. |
| Screen in a fixed order: date and route, applicant, relevance | A good fit should never hide a closed call or an ineligible applicant. |
| Rules ignore the seed's own suggestion | The seed suggestion is shown for comparison. Tests check that both agree on all seven tracks. |
| Facts pick the draft template | An override can stop a draft but cannot unlock a proposal for a closed or unverified call. |
| Confirmations need an applicant, reason, source and date | "Eligible" without those is a guess. Changing a lead's facts clears earlier checks. |
| Approval covers the reviewed text | Editing the draft afterwards marks the review out of date. |
| Some claims carry a companion caveat | RJA evidence always brings the data-quality warning. Pre-pilot percentages always bring the small-sample note. |
| Snapshot date by default | The sample stays reproducible. "Today's date" recalculates deadlines and asks for re-verification after 30 days. The choice resets on reload. |
| Imports replace everything or nothing | A bad file cannot leave a half-merged state. A preview lists what changes. |
| Built page blocks network calls | A content security policy sets `connect-src 'none'`. |

## Modules

- `src/domain/`: pure logic. `screening`, `retrieval`, `drafting`, `brief`, `workflow`, `leads`, `dates`, `labels`, `types`.
- `src/data/`: seed JSON, validation, browser storage, import and export.
- `src/adapters/contracts.ts`: `SourceCollector`, `EvidenceRetriever`, `DraftGenerator` and `StateRepository`, each with one local implementation. These are the seams for later work.
- `src/features/`: one folder per screen.
- `src/app/`: state, hash routing, page shell.

## What the tests cover

Unit tests cover the seven sample tracks, date boundaries, rule order, search, caveats, template choice, citations, workflow gates, seed references, lead validation, import rejection and storage failure. Browser tests cover the full Recoding America walkthrough (consult, draft, review, track, reload, export, reset, import), manual leads, closed rounds, evidence selection, current-date mode, blocked storage, keyboard use, and automated accessibility and overflow checks on every screen. Each browser test also fails on console errors or any outside request.

Not covered: Firefox and Safari, screen readers, whether outside links are still live, and real review times with faculty.

## Compare on the same case

1. Raw posts mix open calls, invitations, awards and letters. Grant Desk labels which is which before judging fit.
2. The sample holds seven tracks from five sponsor groups, 19 sourced claims, four projects and four public messages counted once each.
3. To test the three-question workflow, open Recoding America Fund, answer the consultation, create the draft and record a review.
4. When comparing with another prototype, use the same funding case and compare the classification, unknowns and next action.

## Known gaps

- Work is not shared between people except by exporting and importing a file, which replaces rather than merges.
- Matching is by keyword and theme. It will miss synonyms.
- Fit for seed tracks comes from the analyst's wording. It is not a score.
- "Verified" means a person checked a source on the date shown. The app checks nothing itself.

## Later, only after review

Permitted source collection with human approval, a server-side model limited to approved excerpts, a shared database with accounts and audit logs. No autonomous submission or outreach. Each needs its own privacy and access review.
