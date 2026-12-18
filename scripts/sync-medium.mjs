import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ARTICLE_SLUG_PATTERN,
  MEDIUM_FEED_URL,
  PORTFOLIO_CATEGORIES,
  classifyMediumArticle,
  parseMediumFeed,
  reconcileArticleVerification,
  sanitizeArticleHtml,
  uniqueArticleSlug,
  verifyMediumArticleAvailability,
} from "./medium-sync-core.mjs";

const defaultRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const siteOrigin = "https://seifeldienahmad-portfolio.vercel.app";

async function fetchFeed(url, fetchImpl) {
  const response = await fetchImpl(url, {
    signal: AbortSignal.timeout(15_000),
    headers: { accept: "application/rss+xml,application/xml,text/xml" },
  });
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

async function readRegistryAt(registryPath) {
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
        !Array.isArray(item.categories) ||
        item.categories.length === 0 ||
        item.categories.some(
          (category) => !PORTFOLIO_CATEGORIES.includes(category),
        ) ||
        new Set(item.categories).size !== item.categories.length ||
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

async function readArticle(articleDir, slug) {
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

function metadataFingerprint(article, contentHash = null, contentComplete = null) {
  const fields = { published: article.published !== false, id: article.id, slug: article.slug,
    canonicalUrl: article.canonicalUrl, categories: [...(article.categories ?? [])].sort(),
    title: article.title, excerpt: article.excerpt, publishedAt: article.publishedAt,
    readingTimeMinutes: article.readingTimeMinutes ?? null, tags: [...(article.tags ?? [])].sort(),
    thumbnail: article.thumbnail ?? null, contentHash, contentComplete };
  return createHash("sha256").update(JSON.stringify(fields)).digest("hex");
}

async function atomicWrite(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.tmp`;
  await writeFile(tempPath, data, { encoding: "utf8", flag: "wx" });
  await rename(tempPath, filePath);
}

export function sitemapXml(articles) {
  const routes = [
    "/",
    "/experience",
    "/experience/pentest",
    "/experience/it",
    "/experience/development",
    ...articles.flatMap((article) =>
      article.categories.map(
        (category) => `/experience/${category}/writing/${article.slug}`,
      ),
    ),
  ];
  const uniqueRoutes = [...new Set(routes)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${uniqueRoutes
    .map((route) => `  <url><loc>${siteOrigin}${route}</loc></url>`)
    .join("\n")}\n</urlset>\n`;
}

async function readSyncState(statePath) {
  try {
    const state = JSON.parse(await readFile(statePath, "utf8"));
    if (
      !state ||
      typeof state !== "object" ||
      !state.articles ||
      typeof state.articles !== "object" ||
      Array.isArray(state.articles) ||
      !state.tombstones ||
      typeof state.tombstones !== "object" ||
      Array.isArray(state.tombstones)
    ) {
      throw new Error("Medium synchronization state has an invalid shape");
    }
    for (const [id, record] of Object.entries(state.articles)) {
      if (
        !/^[a-f0-9]{12}$/.test(id) ||
        !record ||
        !["pending_verification", "verification_failed"].includes(
          record.state,
        ) ||
        !Number.isInteger(record.confirmedRemovalObservations) ||
        record.confirmedRemovalObservations < 0 ||
        record.confirmedRemovalObservations > 1 ||
        !["not_found", "ambiguous", "temporary_failure"].includes(
          record.lastOutcome,
        ) ||
        (record.state === "pending_verification" &&
          !["not_found", "ambiguous"].includes(record.lastOutcome)) ||
        (record.state === "verification_failed" &&
          record.lastOutcome !== "temporary_failure") ||
        typeof record.lastCycleId !== "string"
      ) {
        throw new Error(
          "Medium synchronization state has an invalid article record",
        );
      }
    }
    for (const [id, record] of Object.entries(state.tombstones)) {
      if (
        !/^[a-f0-9]{12}$/.test(id) ||
        record?.state !== "unpublished" ||
        typeof record.removedAt !== "string"
      ) {
        throw new Error(
          "Medium synchronization state has an invalid tombstone",
        );
      }
    }
    return state;
  } catch (error) {
    if (error?.code === "ENOENT") {
      return { articles: {}, tombstones: {} };
    }
    throw error;
  }
}

function reconciliationBatch(articles, batchSize, now) {
  if (articles.length <= batchSize) {
    return articles;
  }
  const batchCount = Math.ceil(articles.length / batchSize);
  const quarterHour = Math.floor(now.getTime() / (15 * 60 * 1000));
  const start = (quarterHour % batchCount) * batchSize;
  return articles.slice(start, start + batchSize);
}

function boundedPositiveInteger(value, fallback, maximum) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0
    ? Math.min(parsed, maximum)
    : fallback;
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

export async function syncMedium({
  feedUrl = MEDIUM_FEED_URL,
  root = defaultRoot,
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
  cycleId = `${Date.now()}-${process.pid}-${randomUUID()}`,
  batchSize = boundedPositiveInteger(
    process.env.MEDIUM_RECONCILIATION_BATCH_SIZE,
    10,
    100,
  ),
  requestIntervalMs = boundedPositiveInteger(
    process.env.MEDIUM_REQUEST_INTERVAL_MS,
    1000,
    10_000,
  ),
  sleep = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds)),
  log = (message) => console.log(message),
} = {}) {
  const contentDir = path.join(root, "content", "medium");
  const articleDir = path.join(contentDir, "published");
  const registryPath = path.join(contentDir, "registry.json");
  const statePath = path.join(root, ".github", "medium-sync-state.json");
  const lockPath = path.join(contentDir, ".sync.lock");
  const syncTime = now();
  await mkdir(contentDir, { recursive: true });
  const lock = await open(lockPath, "wx").catch((error) => {
    if (error.code === "EEXIST") {
      throw new Error("A Medium synchronization is already running");
    }
    throw error;
  });

  try {
    const [allPreviousRegistry, syncState, previousStateSource] =
      await Promise.all([
        readRegistryAt(registryPath),
        readSyncState(statePath),
        readFile(statePath, "utf8").catch((error) => {
          if (error?.code === "ENOENT") return "";
          throw error;
        }),
      ]);
    const tombstones = syncState.tombstones;
    const previousRegistry = allPreviousRegistry.filter(
      (item) => !tombstones[item.id],
    );
    const previousByUrl = new Map(
      previousRegistry.map((item) => [item.canonicalUrl, item]),
    );
    const xml = await fetchFeed(feedUrl, fetchImpl);
    const { articles: discovered, skipped } = parseMediumFeed(xml, {
      now: syncTime,
    });
    const registryByUrl = new Map(previousByUrl);
    const slugOwners = new Map(
      previousRegistry.map((article) => [article.slug, article.canonicalUrl]),
    );
    let newArticles = 0;
    let updatedArticles = 0;
    let failedImports = 0;
    let unpublishedArticles = 0;

    await mkdir(articleDir, { recursive: true });

    for (const incoming of discovered) {
      if (tombstones[incoming.id]) {
        log(
          JSON.stringify({
            articleId: incoming.id,
            state: "unpublished",
            outcome: "tombstone_skipped",
          }),
        );
        continue;
      }
      const classified = classifyMediumArticle({
        title: incoming.title,
        excerpt: incoming.excerpt,
        html: incoming.html,
        tags: incoming.tags,
      });
      if (classified.categories.length === 0) {
        const existingMetadata = previousByUrl.get(incoming.canonicalUrl);
        if (existingMetadata) {
          registryByUrl.delete(incoming.canonicalUrl);
          await rm(path.join(articleDir, `${existingMetadata.slug}.json`), {
            force: true,
          });
        }
        log(
          JSON.stringify({
            articleId: incoming.id,
            state: "excluded",
            reason: classified.classification.reason,
          }),
        );
        continue;
      }
      const existingMetadata = previousByUrl.get(incoming.canonicalUrl);
      let candidate = {
        ...incoming,
        categories: classified.categories,
        slug:
          existingMetadata?.slug ??
          uniqueArticleSlug(incoming.slug, incoming.canonicalUrl, slugOwners),
      };
      const existingArticle = existingMetadata
        ? await readArticle(articleDir, existingMetadata.slug)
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
        categories: article.categories,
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
          metadataFingerprint(existingMetadata, existingArticle?.contentHash, existingArticle?.contentComplete) !== metadataFingerprint(metadata, article.contentHash, article.contentComplete)
        ) {
          updatedArticles += 1;
        }
        registryByUrl.set(article.canonicalUrl, metadata);
      } catch {
        failedImports += 1;
      }
    }

    const knownArticles = [...registryByUrl.values()].sort((left, right) =>
      left.id.localeCompare(right.id),
    );
    const checks = reconciliationBatch(knownArticles, batchSize, syncTime);
    const nextSyncState = {
      articles: { ...syncState.articles },
      tombstones: { ...syncState.tombstones },
    };
    for (const [index, metadata] of checks.entries()) {
      if (index > 0 && requestIntervalMs > 0) {
        await sleep(requestIntervalMs);
      }
      const verification = await verifyMediumArticleAvailability(
        metadata.canonicalUrl,
        { fetchImpl },
      );
      const result = reconcileArticleVerification(
        metadata.id,
        nextSyncState.articles[metadata.id],
        verification,
        cycleId,
        syncTime,
      );
      log(
        JSON.stringify({
          articleId: metadata.id,
          state: result.state,
          outcome: verification.outcome,
        }),
      );

      if (result.confirmedRemoved) {
        nextSyncState.tombstones[metadata.id] = {
          state: "unpublished",
          removedAt: syncTime.toISOString(),
        };
        delete nextSyncState.articles[metadata.id];
        registryByUrl.delete(metadata.canonicalUrl);
        unpublishedArticles += 1;
      } else if (result.record) {
        nextSyncState.articles[metadata.id] = result.record;
      } else {
        delete nextSyncState.articles[metadata.id];
      }
    }

    const registry = [...registryByUrl.values()].sort((left, right) =>
      right.publishedAt.localeCompare(left.publishedAt),
    );
    const attemptedAt = syncTime.toISOString();
    const changed =
      newArticles > 0 || updatedArticles > 0 || unpublishedArticles > 0;
    const nextStateSource = `${JSON.stringify(nextSyncState, null, 2)}\n`;
    if (nextStateSource !== previousStateSource) {
      await atomicWrite(statePath, nextStateSource);
    }

    for (const name of await readdir(articleDir)) {
      if (!name.endsWith(".json")) {
        continue;
      }
      const slug = name.slice(0, -5);
      if (!ARTICLE_SLUG_PATTERN.test(slug)) continue;
      const article = await readArticle(articleDir, slug);
      if (article && nextSyncState.tombstones[article.id]) {
        await rm(path.join(articleDir, name), { force: true });
      }
    }

    const pendingVerifications = Object.values(nextSyncState.articles).filter(x => x.state === "pending_verification").length;
    const failedVerifications = Object.values(nextSyncState.articles).filter(x => x.state === "verification_failed").length;
    const healthStatus = failedImports > 0 || failedVerifications > 0 ? "degraded" : pendingVerifications > 0 ? "attention" : "healthy";
    const summary = {
      attemptedAt,
      lastSuccessfulSyncAt: healthStatus === "healthy" ? syncTime.toISOString() : null,
      discoveryStatus: "passed",
      discoveredArticles: discovered.length,
      classificationStatus: "passed",
      importStatus: failedImports === 0 ? "passed" : "failed",
      verificationStatus: failedVerifications > 0 ? "failed" : pendingVerifications > 0 ? "pending" : "passed",
      healthStatus,
      newArticles, updatedArticles, unpublishedArticles, checkedArticles: checks.length,
      pendingVerifications, failedVerifications, skippedArticles: skipped, failedImports,
      totalPublished: registry.length, changed,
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
      unpublished_articles: unpublishedArticles,
      checked_articles: checks.length,
      pending_verifications: summary.pendingVerifications,
      failed_verifications: summary.failedVerifications,
      changed,
      attempted_at: summary.attemptedAt,
      last_successful_sync_at: summary.lastSuccessfulSyncAt ?? "",
      discovery_status: summary.discoveryStatus,
      discovered_articles: summary.discoveredArticles,
      classification_status: summary.classificationStatus,
      import_status: summary.importStatus,
      verification_status: summary.verificationStatus,
      health_status: summary.healthStatus,
    });

    log(JSON.stringify(summary));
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
