# Grant Desk

A small workspace for deciding which funding leads deserve time. It screens each funding track, prepares three questions for a five-minute conversation, builds an internal template draft for a ten-minute review, and tracks what happens next.

This is a student proof of concept, not an official university system. It runs on fixed rules and keyword matching. There is no AI model, server, account, web scraping or submission. Sponsor facts were checked on December 30, 2026 and must be re-verified before use.

## Run it

Needs Node 22 or newer. From the repository root, in PowerShell or any shell:

```
cd app
npm ci
npm run dev
```

## Check it

```
npm test
npm run build
npm run check:dist
npx playwright install chromium
npm run test:e2e
```

- `npm test` runs the rule, matching, drafting, workflow, validation and storage tests.
- `npm run build` type-checks and writes `dist/`.
- `npm run check:dist` scans the build for emails, keys, source maps and private text.
- `npm run test:e2e` drives the built site in Chromium at desktop and phone sizes, under a project subpath like GitHub Pages. Build first.
- `npm run preview` serves the build locally.

## Publish

`.github/workflows/pages.yml` tests, builds and deploys every push to `main`. It needs one repository setting, once: **Settings → Pages → Source → GitHub Actions**. Links use relative paths and `#/` routes, so the repository name does not matter.

## Data and privacy

- `src/data/seed/*.json` is the only copy of the public facts. It is validated when the app starts and in tests. Edit those files to change facts, and update `checked_on` only after checking the source.
- Decisions, drafts and leads you enter are stored unencrypted in your browser. Do not enter confidential or personal information. Exports contain your notes.
- Keep planning notes, past applications and credentials out of this repository. `.gitignore` covers the expected folders; still review what you stage.

See [docs/DESIGN_NOTES.md](docs/DESIGN_NOTES.md) for decisions, the module list, test coverage and known gaps.
