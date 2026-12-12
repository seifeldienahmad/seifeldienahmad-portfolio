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
`content/medium/`. No Medium credentials or visitor-time Medium requests are
used.

The workflow retains previously imported articles if the RSS feed fails or
stops listing them. It updates articles when RSS content changes; it does not
automatically unpublish articles based on a missing feed entry because the feed
may be incomplete. An article should only be removed after its publication
status has been confirmed at Medium. For an explicit unpublish, first confirm
the public Medium URL is no longer available, then remove that article's
registry entry and matching file under `content/medium/published/` in one
content change. Never unpublish based only on a feed failure or omission.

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

When new or changed articles are imported, the workflow commits the sanitized
content to `main` and triggers the Vercel hook. Its response confirms that a
deployment was accepted; the Vercel dashboard reports whether the asynchronous
build ultimately succeeded. If a run fails after the content commit, use
**Re-run jobs** or dispatch the workflow again to safely retry the deployment.
The workflow summary and logs include the last successful sync time and counts
of added, updated, skipped, and failed imports. They never include the hook URL.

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
- Only items returned as published in the public RSS feed are imported.

The current feed provides full content for the articles it lists. If Medium
omits or truncates older articles, an official Medium account export may be
needed for historical backfill; drafts are not imported.
