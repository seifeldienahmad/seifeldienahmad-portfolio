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
`@seifeldienahmad`. GitHub Actions reads its public RSS feed hourly. The sync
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

### One-time deployment setup

1. In Vercel Project Settings → Git → Deploy Hooks, create a production hook
   for the `main` branch.
2. Add the complete hook URL as the repository Actions secret
   `VERCEL_DEPLOY_HOOK_URL`. Treat it as a deployment credential.
3. Ensure repository Actions are permitted to write contents, and that the
   `main` branch allows the workflow's content-only sync commits.
4. Run **Sync public Medium articles** once from the Actions tab to verify the
   initial import and Vercel hook. Subsequent checks run hourly without manual
   action.

When public content changes (including a confirmed removal), the workflow
commits the content and lifecycle state to `main` and triggers the Vercel hook.
Its response confirms that a deployment was accepted; the Vercel dashboard
reports whether the asynchronous build/deployment ultimately succeeded. If a
run fails after the content commit, use **Re-run jobs** or dispatch the
workflow again to safely retry the deployment; the persisted tombstone survives
that retry. The workflow summary and logs include the last successful sync
time, reconciliation outcomes, and counts of added, updated, skipped, failed,
and unpublished articles. They never include the hook URL or canonical article
URLs.

GitHub Actions is used instead of a Vercel Cron Function because this site
publishes article content as build inputs: a serverless function's filesystem
is ephemeral and cannot persist the article registry. The scheduled workflow
can safely update the repository, then trigger a Vercel build. The interval is
configurable in `.github/workflows/medium-sync.yml`.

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

The current feed provides full content for the articles it lists. If Medium
omits or truncates older articles, an official Medium account export may be
needed for historical backfill; drafts are not imported.
