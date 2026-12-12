import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const origin = "https://seifeldienahmad-portfolio.vercel.app";
const registry = JSON.parse(
  await readFile(path.join(root, "content/medium/registry.json"), "utf8"),
);
const outputRoot = path.join(root, "dist/client");
const articleOutputRoot = path.join(outputRoot, "experience/pentest/writing");

assert.ok(
  registry.length > 0,
  "Expected published Medium articles in the registry",
);

for (const article of registry) {
  assert.equal(article.published, true);
  const articlePath = path.join(articleOutputRoot, article.slug, "index.html");
  const [html, source] = await Promise.all([
    readFile(articlePath, "utf8"),
    readFile(
      path.join(root, "content/medium/published", `${article.slug}.json`),
      "utf8",
    ),
  ]);
  const content = JSON.parse(source);

  assert.ok(html.includes(article.title), `Missing title for ${article.slug}`);
  assert.ok(
    html.includes(`<link rel="canonical" href="${article.canonicalUrl}"/>`),
    `Missing Medium canonical URL for ${article.slug}`,
  );
  assert.ok(
    html.includes(content.html.slice(0, 100)),
    `Missing sanitized article body for ${article.slug}`,
  );
}

const builtArticlePages = await readdir(articleOutputRoot);
assert.equal(
  builtArticlePages.length,
  registry.length,
  "Build contains an unexpected article route or omitted a published article",
);

const sitemap = await readFile(path.join(outputRoot, "sitemap.xml"), "utf8");
const robots = await readFile(path.join(outputRoot, "robots.txt"), "utf8");
for (const article of registry) {
  assert.ok(
    sitemap.includes(`${origin}/experience/pentest/writing/${article.slug}`),
    `Sitemap omitted ${article.slug}`,
  );
}
assert.ok(robots.includes(`${origin}/sitemap.xml`));

console.log(
  `Verified ${registry.length} sanitized, prerendered Medium article pages.`,
);
