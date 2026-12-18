# Seif Eldien Ahmad Mohammad — Portfolio

Personal portfolio built with React, TypeScript, TanStack Start/Router, Vite,
Tailwind CSS, and Motion. The production site is
<https://seifeldienahmad-portfolio.vercel.app>.

## Development

This repository uses npm and the checked-in `package-lock.json`.

```sh
npm ci
npm run dev
npm test
npm run build
```

## Medium writing synchronization

The Pentesting experience page lists public articles from the Medium account
`@seifeldienahmad`. GitHub Actions polls its public RSS feed every 15 minutes. The sync
script validates each Medium URL and publication date, sanitizes article HTML,
and writes the published registry and per-article content under
`content/medium/`. RSS is used only for discovery and updates; articles absent
from a feed response are retained. The workflow separately checks saved
canonical Medium URLs in small, rate-limited batches using ordinary public
article pages. No Medium credentials or visitor-time Medium requests are used.

One public 404 or 410 only marks an article `pending_verification`. A second
such response in a separate synchronization run confirms removal. Successful
article metadata checks restore the `published` state; network, timeout,
permission, rate-limit, server, and ambiguous page responses never unpublish
content. Lifecycle counters and ID-only tombstones are persisted in
`.github/medium-sync-state.json`; that operational file is not imported into
the app or copied into the static output. Confirmed removals delete the cached
article JSON, update the public registry and sitemaps, and prevent later RSS
re-imports. Article images are referenced from Medium's public CDN and are not
locally cached.

### Deployment and workflow behavior

Vercel Git Integration is the single deployment authority. A commit to the
configured production branch (`main`) triggers one production deployment;
pushes to non-production branches create Preview deployments. The sync
workflow does not call a Vercel Deploy Hook and does not require a deployment
hook secret.

The scheduled workflow runs from the repository's default branch. A manual
**workflow_dispatch** uses the branch selected in GitHub Actions, checks out
that branch, and commits generated content and lifecycle state back to that
same branch. This makes manual testing on a feature branch safe: it cannot push
to `main` or trigger a production deployment. Ensure Actions has permission to
write to the selected branch and that branch rules permit the workflow's
content-only commit.

The workflow runs synchronization, tests, the static build, and the generated
article verification before it creates a content commit. It writes stage
results and lifecycle counters to the GitHub Actions summary. The content
commit is pushed once; Vercel Git Integration handles the resulting Preview
or Production deployment. There is no second deploy-hook request.

GitHub Actions is used instead of a Vercel Cron Function because this site
publishes article content as build inputs: a serverless function's filesystem
is ephemeral and cannot persist the article registry. The scheduled workflow
can safely update the repository, then Git integration builds the selected
branch. The interval is configurable in `.github/workflows/medium-sync.yml`.

`package.json`, `package-lock.json`, `.nvmrc`, GitHub Actions, and Vercel's
Node.js project setting are aligned on Node 24 and npm 12.2.2. Run `npm ci`
with that toolchain to reproduce CI behavior.

### Routes and content

- `/experience/pentest` includes the synchronized Writing section.
- `/experience/pentest/writing/$slug` is one generic article route for every
  published article.
- Article slugs are descriptive and include the stable Medium story ID.
- Article pages use the original Medium URL as their canonical URL.
- RSS entries are imported unless their Medium ID has a confirmed deletion
  tombstone; RSS absence never removes an existing article.
- New and updated articles are classified deterministically into one or more
  of `it`, `pentest`, and `development`. Generic announcements are excluded,
  and Medium tags are secondary evidence rather than category decisions.
- Category pages share the reusable WritingSection and one article renderer.
  Valid category routes are generated under `/experience/{it,pentest,development}/writing/$slug`.

The RSS feed is a bounded discovery window, not a complete archive or a paginated API. If more than the feed's returned items are published between successful polls, or the workflow is unavailable long enough for new posts to fall outside that window, RSS alone cannot recover those unseen entries. A Medium account export is required for a guaranteed historical backfill; drafts are not imported. The workflow retains every article already imported, even when RSS later omits it.
