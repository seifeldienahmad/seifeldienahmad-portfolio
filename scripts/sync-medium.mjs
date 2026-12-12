import { createHash } from "node:crypto";
import { mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ARTICLE_SLUG_PATTERN,
  MEDIUM_FEED_URL,
  parseMediumFeed,
  sanitizeArticleHtml,
  uniqueArticleSlug,
} from "./medium-sync-core.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = path.join(root, "content", "medium");
const articleDir = path.join(contentDir, "published");
const registryPath = path.join(contentDir, "registry.json");
const lockPath = path.join(contentDir, ".sync.lock");
const siteOrigin = "https://seifeldienahmad-portfolio.vercel.app";

async function fetchFeed(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) {
    throw new Error(`Medium RSS request failed with HTTP ${response.status}`);
  }
  if (!response.body) {
    throw new Error("Medium RSS response had no body");
  }
  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 5 * 1024 * 1024) {
        await reader.cancel();
        throw new Error("Medium RSS response exceeded the 5 MiB limit");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function readRegistry() {
  try {
    const parsed = JSON.parse(await readFile(registryPath, "utf8"));
    if (!Array.isArray(parsed)) {
      throw new Error("Medium article registry must be a JSON array");
    }
    const slugs = new Set();
    for (const item of parsed) {
      if (
        !item ||
        typeof item.canonicalUrl !== "string" ||
        item.published === false ||
        !ARTICLE_SLUG_PATTERN.test(item.slug) ||
        slugs.has(item.slug)
      ) {
        throw new Error(
          "Medium article registry contains invalid or duplicate entries",
        );
      }
      slugs.add(item.slug);
    }
    return parsed.map((item) => ({ ...item, published: true }));
  } catch (error) {
    if (error?.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

async function readArticle(slug) {
  if (!ARTICLE_SLUG_PATTERN.test(slug)) {
    throw new Error(`Refusing malformed article slug from registry: ${slug}`);
  }
  try {
    return JSON.parse(
      await readFile(path.join(articleDir, `${slug}.json`), "utf8"),
    );
  } catch (error) {
    if (error?.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

async function atomicWrite(filePath, data) {
  const tempPath = `${filePath}.${process.pid}.tmp`;
  await writeFile(tempPath, data, { encoding: "utf8", flag: "wx" });
  await rename(tempPath, filePath);
}

function sitemapXml(articles) {
  const routes = [
    "/",
    "/experience",
    "/experience/pentest",
    "/experience/it",
    "/experience/development",
    ...articles.map((article) => `/experience/pentest/writing/${article.slug}`),
  ];
  const uniqueRoutes = [...new Set(routes)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${uniqueRoutes
    .map((route) => `  <url><loc>${siteOrigin}${route}</loc></url>`)
    .join("\n")}\n</urlset>\n`;
}

async function writeGitHubOutput(values) {
  if (!process.env.GITHUB_OUTPUT) {
    return;
  }
  const output = Object.entries(values)
    .map(([key, value]) => `${key}=${String(value)}`)
    .join("\n");
  await writeFile(process.env.GITHUB_OUTPUT, `${output}\n`, { flag: "a" });
}

export async function syncMedium({ feedUrl = MEDIUM_FEED_URL } = {}) {
  await mkdir(contentDir, { recursive: true });
  const lock = await open(lockPath, "wx").catch((error) => {
    if (error.code === "EEXIST") {
      throw new Error("A Medium synchronization is already running");
    }
    throw error;
  });

  try {
    const previousRegistry = await readRegistry();
    const previousByUrl = new Map(
      previousRegistry.map((item) => [item.canonicalUrl, item]),
    );
    const xml = await fetchFeed(feedUrl);
    const { articles: discovered, skipped } = parseMediumFeed(xml);
    const registryByUrl = new Map(previousByUrl);
    const slugOwners = new Map(
      previousRegistry.map((article) => [article.slug, article.canonicalUrl]),
    );
    let newArticles = 0;
    let updatedArticles = 0;
    let failedImports = 0;

    await mkdir(articleDir, { recursive: true });

    for (const incoming of discovered) {
      const existingMetadata = previousByUrl.get(incoming.canonicalUrl);
      let candidate = {
        ...incoming,
        slug:
          existingMetadata?.slug ??
          uniqueArticleSlug(incoming.slug, incoming.canonicalUrl, slugOwners),
      };
      const existingArticle = existingMetadata
        ? await readArticle(existingMetadata.slug)
        : null;
      const article = {
        ...candidate,
        html: sanitizeArticleHtml(candidate.html),
      };

      if (!article.html) {
        article.html = `<p>Full article content is not available in the public feed. <a href="${article.canonicalUrl}">Read it on Medium</a>.</p>`;
      }
      if (
        existingArticle &&
        !incoming.contentComplete &&
        existingArticle.html
      ) {
        article.html = existingArticle.html;
        article.contentComplete = existingArticle.contentComplete;
      }
      article.contentHash = createHash("sha256")
        .update(article.html)
        .digest("hex");

      const metadata = {
        published: true,
        id: article.id,
        slug: article.slug,
        canonicalUrl: article.canonicalUrl,
        title: article.title,
        excerpt: article.excerpt,
        publishedAt: article.publishedAt,
        readingTimeMinutes: article.readingTimeMinutes,
        tags: article.tags,
        thumbnail: article.thumbnail,
      };

      try {
        await atomicWrite(
          path.join(articleDir, `${article.slug}.json`),
          `${JSON.stringify(article, null, 2)}\n`,
        );
        slugOwners.set(article.slug, article.canonicalUrl);
        if (!existingMetadata) {
          newArticles += 1;
        } else if (
          existingMetadata.title !== metadata.title ||
          existingMetadata.excerpt !== metadata.excerpt ||
          existingMetadata.publishedAt !== metadata.publishedAt ||
          existingArticle?.contentHash !== article.contentHash
        ) {
          updatedArticles += 1;
        }
        registryByUrl.set(article.canonicalUrl, metadata);
      } catch {
        failedImports += 1;
      }
    }

    const registry = [...registryByUrl.values()].sort((left, right) =>
      right.publishedAt.localeCompare(left.publishedAt),
    );
    const attemptedAt = new Date().toISOString();
    const summary = {
      attemptedAt,
      lastSuccessfulSyncAt:
        failedImports === 0 ? new Date().toISOString() : null,
      newArticles,
      updatedArticles,
      skippedArticles: skipped,
      failedImports,
      totalPublished: registry.length,
    };

    const sitemap = sitemapXml(registry);
    await atomicWrite(registryPath, `${JSON.stringify(registry, null, 2)}\n`);
    await atomicWrite(path.join(root, "sitemap.xml"), sitemap);
    await atomicWrite(path.join(root, "public", "sitemap.xml"), sitemap);
    await writeGitHubOutput({
      new_articles: newArticles,
      updated_articles: updatedArticles,
      skipped_articles: skipped,
      failed_imports: failedImports,
      total_published: registry.length,
      changed: newArticles > 0 || updatedArticles > 0,
      attempted_at: summary.attemptedAt,
      last_successful_sync_at: summary.lastSuccessfulSyncAt,
    });

    console.log(JSON.stringify(summary));
    if (failedImports > 0) {
      throw new Error(`${failedImports} article(s) could not be stored`);
    }
    return summary;
  } finally {
    await lock.close();
    await rm(lockPath, { force: true });
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  syncMedium().catch((error) => {
    console.error(`Medium synchronization failed: ${error.message}`);
    process.exitCode = 1;
  });
}
