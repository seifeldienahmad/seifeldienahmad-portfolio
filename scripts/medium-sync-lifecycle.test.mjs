import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { syncMedium } from "./sync-medium.mjs";

const feedUrl = "https://medium.com/feed/@test";
const syncTime = new Date("2026-12-01T10:00:00.000Z");
const oldArticle = {
  published: true,
  id: "0123456789ab",
  slug: "old-article-0123456789ab",
  canonicalUrl: "https://seifeldienahmad.medium.com/old-article-0123456789ab",
  categories: ["pentest"],
  title: "Penetration Testing Lab",
  excerpt:
    "A practical penetration testing lab with enumeration and exploitation.",
  publishedAt: "2025-01-01T00:00:00.000Z",
  readingTimeMinutes: 1,
  tags: [],
  thumbnail: null,
};

function feedItem({
  title,
  id,
  content = "<p>Public article content</p>",
  publishedAt = "2026-10-12T10:00:00Z",
  link,
} = {}) {
  return `<item><title><![CDATA[${title}]]></title><link>${link ?? `https://seifeldienahmad.medium.com/${title.toLowerCase().replaceAll(" ", "-")}-${id}`}</link><pubDate>${publishedAt}</pubDate><content:encoded><![CDATA[${content}]]></content:encoded></item>`;
}

function feed(...items) {
  return `<?xml version="1.0"?><rss version="2.0"><channel>${items.join("")}</channel></rss>`;
}

function availablePage(canonicalUrl) {
  return new Response(
    `<html><head><link rel="canonical" href="${canonicalUrl}"></head><body><article>Available</article></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

async function createFixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "medium-sync-"));
  const articleDir = path.join(root, "content/medium/published");
  await mkdir(articleDir, { recursive: true });
  await writeFile(
    path.join(root, "content/medium/registry.json"),
    `${JSON.stringify([oldArticle], null, 2)}\n`,
  );
  await writeFile(
    path.join(articleDir, `${oldArticle.slug}.json`),
    `${JSON.stringify(
      {
        ...oldArticle,
        html: "<p>Cached old content</p>",
        contentHash: "old-content",
        contentComplete: true,
      },
      null,
      2,
    )}\n`,
  );
  return { root, articleDir };
}

function fakeFetch({ rss, articleStatus = () => 200 }) {
  return async (url) => {
    if (String(url) === feedUrl) {
      return new Response(rss, {
        headers: { "content-type": "application/rss+xml" },
      });
    }

    const canonicalUrl = String(url);
    const status = articleStatus(canonicalUrl);
    if (status !== 200) {
      return new Response("Not available", {
        status,
        headers: { "content-type": "text/html" },
      });
    }
    return availablePage(canonicalUrl);
  };
}

async function runSync(root, options = {}) {
  return syncMedium({
    root,
    feedUrl,
    fetchImpl: fakeFetch(options),
    now: () => syncTime,
    cycleId: options.cycleId ?? "test-cycle",
    batchSize: 20,
    requestIntervalMs: 0,
    log: () => {},
  });
}

test("RSS omission and older articles remain published while new discovery works", async (t) => {
  const { root, articleDir } = await createFixture();
  t.after(() => rm(root, { recursive: true, force: true }));

  const summary = await runSync(root, {
    rss: feed(
      feedItem({
        title: "Python Penetration Testing Tool",
        id: "abcdef012345",
        content:
          "<p>I developed Python source code for penetration testing, reconnaissance, exploitation, and automation.</p>",
      }),
    ),
  });
  const registry = JSON.parse(
    await readFile(path.join(root, "content/medium/registry.json"), "utf8"),
  );

  assert.equal(summary.newArticles, 1);
  assert.equal(summary.unpublishedArticles, 0);
  assert.ok(registry.some((article) => article.id === oldArticle.id));
  assert.ok(registry.some((article) => article.id === "abcdef012345"));
  assert.ok(
    await readFile(path.join(articleDir, `${oldArticle.slug}.json`), "utf8"),
  );
});

test("invalid RSS cannot remove known articles or change the registry", async (t) => {
  const { root } = await createFixture();
  t.after(() => rm(root, { recursive: true, force: true }));
  const registryPath = path.join(root, "content/medium/registry.json");
  const before = await readFile(registryPath, "utf8");

  await assert.rejects(
    runSync(root, { rss: "<html>rate limited</html>" }),
    /malformed|RSS/,
  );
  assert.equal(await readFile(registryPath, "utf8"), before);
  await assert.rejects(
    readFile(path.join(root, ".github/medium-sync-state.json")),
    { code: "ENOENT" },
  );
});

test("category-only metadata changes are detected even when article content is unchanged", async (t) => {
  const { root, articleDir } = await createFixture();
  t.after(() => rm(root, { recursive: true, force: true }));
  const title = "Windows Server Active Directory Administration";
  const html = "<p>Configured Windows Server, Active Directory, DNS, and DHCP. Performed penetration testing reconnaissance, enumeration, and exploitation.</p>";
  const excerpt = "Configured Windows Server, Active Directory, DNS, and DHCP. Performed penetration testing reconnaissance, enumeration, and exploitation.";
  const contentHash = (await import("node:crypto")).createHash("sha256").update(html).digest("hex");
  const previous = { ...oldArticle, title, excerpt, publishedAt: "2026-10-12T10:00:00.000Z", categories: ["pentest"], contentHash, contentComplete: true };
  await writeFile(path.join(root, "content/medium/registry.json"), JSON.stringify([previous], null, 2) + "\n");
  await writeFile(path.join(articleDir, previous.slug + ".json"), JSON.stringify({ ...previous, html }, null, 2) + "\n");
  const result = await runSync(root, { rss: feed(feedItem({ title, id: previous.id, content: html, link: previous.canonicalUrl })) });
  const registry = JSON.parse(await readFile(path.join(root, "content/medium/registry.json"), "utf8"));
  assert.equal(result.updatedArticles, 1);
  assert.equal(result.changed, true);
  assert.deepEqual(registry[0].categories, ["it", "pentest"]);
});

test("temporary verification failures are reported as degraded and never count as successful sync", async (t) => {
  const { root } = await createFixture();
  t.after(() => rm(root, { recursive: true, force: true }));
  const result = await runSync(root, {
    rss: feed(feedItem({ title: "Penetration Testing Lab", id: oldArticle.id, link: oldArticle.canonicalUrl, content: "<p>Penetration testing reconnaissance, enumeration, and exploitation.</p>" })),
    articleStatus: () => 429,
  });
  assert.equal(result.verificationStatus, "failed");
  assert.equal(result.healthStatus, "degraded");
  assert.equal(result.lastSuccessfulSyncAt, null);
  assert.equal(result.failedVerifications, 1);
});

test("two removal cycles unpublish, remove public references, and tombstone re-imports", async (t) => {
  const { root, articleDir } = await createFixture();
  t.after(() => rm(root, { recursive: true, force: true }));
  const staleRss = feed(
    feedItem({
      title: "Penetration Testing Lab",
      id: oldArticle.id,
      content:
        "<p>This penetration testing lab covers reconnaissance, enumeration, exploitation, and mitigation.</p>",
      link: oldArticle.canonicalUrl,
    }),
  );
  const removed = (url) => (url === oldArticle.canonicalUrl ? 404 : 200);

  const first = await runSync(root, {
    rss: staleRss,
    articleStatus: removed,
    cycleId: "removal-cycle-1",
  });
  assert.equal(first.unpublishedArticles, 0);
  assert.equal(first.pendingVerifications, 1);
  assert.ok(
    JSON.parse(
      await readFile(path.join(root, "content/medium/registry.json"), "utf8"),
    ).some((article) => article.id === oldArticle.id),
  );

  const second = await runSync(root, {
    rss: staleRss,
    articleStatus: removed,
    cycleId: "removal-cycle-2",
  });
  const registryPath = path.join(root, "content/medium/registry.json");
  const registry = JSON.parse(await readFile(registryPath, "utf8"));
  const stateSource = await readFile(
    path.join(root, ".github/medium-sync-state.json"),
    "utf8",
  );
  const state = JSON.parse(stateSource);
  const sitemap = await readFile(path.join(root, "sitemap.xml"), "utf8");

  assert.equal(second.unpublishedArticles, 1);
  assert.ok(!registry.some((article) => article.id === oldArticle.id));
  assert.ok(!sitemap.includes(oldArticle.slug));
  assert.ok(!stateSource.includes(oldArticle.canonicalUrl));
  assert.equal(state.tombstones[oldArticle.id].state, "unpublished");
  assert.deepEqual(Object.keys(state.tombstones[oldArticle.id]).sort(), [
    "removedAt",
    "state",
  ]);
  await assert.rejects(
    readFile(path.join(articleDir, `${oldArticle.slug}.json`)),
    { code: "ENOENT" },
  );

  const retry = await runSync(root, {
    rss: staleRss,
    articleStatus: () => 200,
    cycleId: "deployment-retry",
  });
  assert.equal(retry.newArticles, 0);
  assert.equal(retry.totalPublished, 0);
  assert.equal(retry.changed, false);
  assert.ok(
    !JSON.parse(await readFile(registryPath, "utf8")).some(
      (article) => article.id === oldArticle.id,
    ),
  );
  await assert.rejects(
    readFile(path.join(articleDir, `${oldArticle.slug}.json`)),
    { code: "ENOENT" },
  );
});

test("valid article updates and duplicate RSS entries are idempotent", async (t) => {
  const { root } = await createFixture();
  t.after(() => rm(root, { recursive: true, force: true }));
  const updated = feedItem({
    title: "Penetration Testing Lab",
    id: oldArticle.id,
    content: "<p>Updated public content</p>",
    link: oldArticle.canonicalUrl,
  });
  const summary = await runSync(root, {
    rss: feed(updated, updated),
    articleStatus: () => 200,
  });
  const registry = JSON.parse(
    await readFile(path.join(root, "content/medium/registry.json"), "utf8"),
  );
  const article = JSON.parse(
    await readFile(
      path.join(root, "content/medium/published", `${oldArticle.slug}.json`),
      "utf8",
    ),
  );

  assert.equal(summary.newArticles, 0);
  assert.equal(summary.updatedArticles, 1);
  assert.equal(registry.length, 1);
  assert.match(article.html, /Updated public content/);
});
