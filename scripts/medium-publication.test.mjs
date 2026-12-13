import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = path.join(root, "content", "medium");

test("public registry and build inputs contain published Medium articles only", async () => {
  const registry = JSON.parse(
    await readFile(path.join(contentDir, "registry.json"), "utf8"),
  );
  assert.ok(Array.isArray(registry));
  assert.ok(
    !registry.some((article) => article.id === "d2edda8275f7"),
    "Owner-confirmed deleted article remains in the public registry",
  );

  const slugs = new Set();
  const articleContents = [];
  for (const article of registry) {
    assert.equal(article.published, true);
    assert.ok(Array.isArray(article.categories));
    assert.ok(article.categories.length > 0);
    assert.ok(
      article.categories.every((category) =>
        ["it", "pentest", "development"].includes(category),
      ),
    );
    assert.match(
      article.slug,
      /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{12}(?:-[a-f0-9]{4,12})?$/,
    );
    assert.equal(slugs.has(article.slug), false);
    slugs.add(article.slug);

    const url = new URL(article.canonicalUrl);
    assert.equal(url.protocol, "https:");
    assert.ok(
      url.hostname === "medium.com" || url.hostname.endsWith(".medium.com"),
    );

    const source = await readFile(
      path.join(contentDir, "published", `${article.slug}.json`),
      "utf8",
    );
    const content = JSON.parse(source);
    articleContents.push(content);
    assert.equal(content.slug, article.slug);
    assert.doesNotMatch(
      content.html,
      /<(?:script|svg|iframe)\b|\bon[a-z]+\s*=|javascript:|\bdata:/i,
    );
  }

  for (const content of articleContents) {
    for (const [, href] of content.html.matchAll(/\bhref="([^"]+)"/g)) {
      const target = new URL(
        href,
        "https://seifeldienahmad-portfolio.vercel.app",
      );
      if (
        target.origin === "https://seifeldienahmad-portfolio.vercel.app" &&
        target.pathname.startsWith("/experience/pentest/writing/")
      ) {
        const targetSlug = decodeURIComponent(
          target.pathname.split("/").at(-1),
        );
        assert.ok(
          slugs.has(targetSlug),
          `Article content references an unpublished article: ${targetSlug}`,
        );
      }
    }
  }

  const publishedFiles = (await readdir(path.join(contentDir, "published")))
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -5));
  assert.deepEqual(new Set(publishedFiles), slugs);

  const state = JSON.parse(
    await readFile(path.join(root, ".github/medium-sync-state.json"), "utf8"),
  );
  assert.equal(state.tombstones["d2edda8275f7"]?.state, "unpublished");
  await assert.rejects(
    readFile(
      path.join(
        contentDir,
        "published",
        "it-technical-support-program-at-the-national-telecommunication-institute-d2edda8275f7.json",
      ),
    ),
    { code: "ENOENT" },
  );
  for (const sitemapPath of [
    path.join(root, "sitemap.xml"),
    path.join(root, "public/sitemap.xml"),
  ]) {
    const sitemap = await readFile(sitemapPath, "utf8");
    assert.doesNotMatch(sitemap, /d2edda8275f7/);
  }
});
