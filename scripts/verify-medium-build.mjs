import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const origin = "https://seifeldienahmad-portfolio.vercel.app";
const registry = JSON.parse(
  await readFile(path.join(root, "content/medium/registry.json"), "utf8"),
);
const statePath = path.join(root, ".github/medium-sync-state.json");
const syncState = await readFile(statePath, "utf8")
  .then((source) => JSON.parse(source))
  .catch((error) => {
    if (error?.code === "ENOENT") {
      return { tombstones: {} };
    }
    throw error;
  });
const outputRoot = path.join(root, "dist/client");
const articleOutputRoot = path.join(outputRoot, "experience/pentest/writing");
const writingListing = await readFile(
  path.join(outputRoot, "experience/pentest/index.html"),
  "utf8",
);

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const entryPath = path.join(directory, entry.name);
      return entry.isDirectory() ? listFiles(entryPath) : [entryPath];
    }),
  );
  return nested.flat();
}

async function unusedPort() {
  const listener = createServer();
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const address = listener.address();
  await new Promise((resolve, reject) => {
    listener.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
}

async function verifyMissingArticleReturns404() {
  const port = await unusedPort();
  const preview = spawn(
    process.execPath,
    [
      path.join(root, "node_modules/vite/bin/vite.js"),
      "preview",
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--strictPort",
    ],
    { cwd: root, stdio: "ignore" },
  );
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 50; attempt += 1) {
      if (preview.exitCode !== null) {
        throw new Error("Vite preview exited before starting");
      }
      let response;
      try {
        response = await fetch(`${baseUrl}/experience/pentest`, {
          signal: AbortSignal.timeout(500),
        });
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
        continue;
      }
      assert.equal(response.status, 200);
      ready = true;
      break;
    }
    assert.ok(ready, "Vite preview did not start in time");
    const response = await fetch(
      `${baseUrl}/experience/pentest/writing/deleted-article-ffffffffffff`,
    );
    assert.equal(response.status, 404);
  } finally {
    if (preview.exitCode === null && preview.signalCode === null) {
      const exited = once(preview, "exit");
      preview.kill();
      await exited;
    }
  }
}

assert.ok(
  registry.length > 0,
  "Expected published Medium articles in the registry",
);

for (const article of registry) {
  assert.equal(article.published, true);
  assert.ok(
    writingListing.includes(`/experience/pentest/writing/${article.slug}`),
    `Writing listing omitted ${article.slug}`,
  );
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
const builtFiles = await listFiles(outputRoot);
const builtText = await Promise.all(
  builtFiles
    .filter((filePath) => /\.(?:html|js|json|css|xml)$/i.test(filePath))
    .map((filePath) => readFile(filePath, "utf8")),
);
for (const article of registry) {
  assert.ok(
    sitemap.includes(`${origin}/experience/pentest/writing/${article.slug}`),
    `Sitemap omitted ${article.slug}`,
  );
}
const sourceArticles = await Promise.all(
  (await readdir(path.join(root, "content/medium/published")))
    .filter((name) => name.endsWith(".json"))
    .map((name) =>
      readFile(path.join(root, "content/medium/published", name), "utf8").then(
        JSON.parse,
      ),
    ),
);
for (const id of Object.keys(syncState.tombstones)) {
  assert.ok(
    !registry.some((article) => article.id === id),
    `Unpublished article remains in the registry: ${id}`,
  );
  assert.ok(
    !sourceArticles.some((article) => article.id === id),
    `Unpublished article content remains in the source store: ${id}`,
  );
  assert.ok(
    !sitemap.includes(`-${id}`),
    `Sitemap contains an unpublished article route: ${id}`,
  );
  assert.ok(
    builtText.every((content) => !content.includes(id)),
    `Build assets contain unpublished article metadata: ${id}`,
  );
  assert.ok(
    builtFiles.every((filePath) => !filePath.includes(id)),
    `Build contains an unpublished article asset: ${id}`,
  );
}
assert.ok(
  builtFiles.every((filePath) => !filePath.includes("medium-sync-state")),
  "Build contains internal Medium lifecycle state",
);
assert.ok(robots.includes(`${origin}/sitemap.xml`));
await verifyMissingArticleReturns404();

console.log(
  `Verified ${registry.length} sanitized, prerendered Medium article pages and unknown-article 404.`,
);
