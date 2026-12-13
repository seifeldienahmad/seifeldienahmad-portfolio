import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ARTICLE_SLUG_PATTERN,
  PORTFOLIO_CATEGORIES,
  classifyMediumArticle,
} from "./medium-sync-core.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = path.join(root, "content", "medium");
const articleDir = path.join(contentDir, "published");
const registryPath = path.join(contentDir, "registry.json");
const statePath = path.join(root, ".github", "medium-sync-state.json");
const summaryPath = path.join(
  root,
  ".github",
  "medium-classification-migration.json",
);
const origin = "https://seifeldienahmad-portfolio.vercel.app";

const registry = JSON.parse(await readFile(registryPath, "utf8"));
const state = JSON.parse(await readFile(statePath, "utf8"));
const migration = [];
const nextRegistry = [];

for (const metadata of registry) {
  if (!metadata?.id || state.tombstones[metadata.id]) {
    continue;
  }
  if (
    !ARTICLE_SLUG_PATTERN.test(metadata.slug) ||
    typeof metadata.canonicalUrl !== "string"
  ) {
    throw new Error("Existing Medium registry entry is invalid");
  }

  const articlePath = path.join(articleDir, `${metadata.slug}.json`);
  let article;
  try {
    article = JSON.parse(await readFile(articlePath, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") {
      continue;
    }
    throw error;
  }

  const result = classifyMediumArticle({
    title: article.title,
    excerpt: article.excerpt,
    html: article.html,
    tags: article.tags,
  });
  if (result.categories.length === 0) {
    await rm(articlePath, { force: true });
    migration.push({
      id: metadata.id,
      slug: metadata.slug,
      title: metadata.title,
      status: "excluded",
      categories: [],
      reason: result.classification.reason,
    });
    continue;
  }
  for (const category of result.categories) {
    if (!PORTFOLIO_CATEGORIES.includes(category)) {
      throw new Error(`Unknown portfolio category: ${category}`);
    }
  }

  const nextMetadata = {
    ...metadata,
    published: true,
    categories: result.categories,
  };
  const nextArticle = {
    ...article,
    categories: result.categories,
  };
  await writeFile(articlePath, `${JSON.stringify(nextArticle, null, 2)}\n`);
  nextRegistry.push(nextMetadata);
  migration.push({
    id: metadata.id,
    slug: metadata.slug,
    title: metadata.title,
    status: "classified",
    categories: result.categories,
    reason: result.classification.reason,
  });
}

for (const name of await readdir(articleDir)) {
  if (!name.endsWith(".json")) continue;
  const article = JSON.parse(
    await readFile(path.join(articleDir, name), "utf8"),
  );
  if (state.tombstones[article.id]) {
    await rm(path.join(articleDir, name), { force: true });
  }
}

nextRegistry.sort((left, right) =>
  right.publishedAt.localeCompare(left.publishedAt),
);
await writeFile(registryPath, `${JSON.stringify(nextRegistry, null, 2)}\n`);

const routes = [
  "/",
  "/experience",
  "/experience/pentest",
  "/experience/it",
  "/experience/development",
  ...nextRegistry.flatMap((article) =>
    article.categories.map(
      (category) => `/experience/${category}/writing/${article.slug}`,
    ),
  ),
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
  ...new Set(routes),
]
  .map((route) => `  <url><loc>${origin}${route}</loc></url>`)
  .join("\n")}\n</urlset>\n`;
await mkdir(path.join(root, "public"), { recursive: true });
await writeFile(path.join(root, "sitemap.xml"), sitemap);
await writeFile(path.join(root, "public", "sitemap.xml"), sitemap);
await writeFile(
  summaryPath,
  `${JSON.stringify(
    {
      migratedAt: "2026-12-13T00:00:00.000Z",
      articles: migration,
    },
    null,
    2,
  )}\n`,
);

console.log(
  JSON.stringify(
    { migrated: migration.length, published: nextRegistry.length },
    null,
    2,
  ),
);
