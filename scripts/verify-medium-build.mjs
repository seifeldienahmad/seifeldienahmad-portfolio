import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  readProjectImageReferences,
  validateProjectImageSource,
} from "./project-image-assets.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const origin = "https://seifeldienahmad-portfolio.vercel.app";
const registry = JSON.parse(
  await readFile(path.join(root, "content/medium/registry.json"), "utf8"),
);
const projectImages = await readProjectImageReferences(root);
await validateProjectImageSource(root, projectImages);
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
const homePage = await readFile(path.join(outputRoot, "index.html"), "utf8");
const articleOutputRoot = path.join(outputRoot, "experience");
const writingListings = await Promise.all(
  ["it", "pentest", "development"].map(async (category) => [
    category,
    await readFile(
      path.join(outputRoot, "experience", category, "index.html"),
      "utf8",
    ),
  ]),
).then((entries) => Object.fromEntries(entries));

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
    for (const route of [
      "/experience/pentest/writing/deleted-article-ffffffffffff",
      "/experience/pentest/writing/it-technical-support-program-at-the-national-telecommunication-institute-d2edda8275f7",
      "/experience/it/writing/it-technical-support-program-at-the-national-telecommunication-institute-d2edda8275f7",
      "/experience/development/writing/it-technical-support-program-at-the-national-telecommunication-institute-d2edda8275f7",
    ]) {
      const response = await fetch(`${baseUrl}${route}`);
      assert.equal(response.status, 404, `Expected 404 for ${route}`);
    }
    for (const { title, image } of projectImages) {
      const sourcePath = path.join(root, "public", image.slice(1));
      const outputPath = path.join(outputRoot, image.slice(1));
      const sourceBytes = await readFile(sourcePath);
      const outputBytes = await readFile(outputPath);
      assert.deepEqual(
        outputBytes,
        sourceBytes,
        `Production output omitted or changed image for ${title}`,
      );

      const response = await fetch(`${baseUrl}${encodeURI(image)}`);
      assert.equal(response.status, 200, `Image request failed: ${image}`);
      assert.match(
        response.headers.get("content-type") ?? "",
        image.endsWith(".png") ? /^image\/png\b/i : /^image\/jpeg\b/i,
        `Image response returned a non-image content type: ${image}`,
      );
      const servedBytes = Buffer.from(await response.arrayBuffer());
      assert.deepEqual(
        servedBytes,
        sourceBytes,
        `Image response body did not match the project asset: ${title}`,
      );
    }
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

for (const { title, image } of projectImages) {
  const imageTag = [...homePage.matchAll(/<img\b[^>]*>/g)].find(
    ([tag]) =>
      tag.includes(`src="${image}"`) &&
      tag.includes(`alt="${title} project preview"`),
  );
  assert.ok(
    imageTag,
    `Home page does not map the expected image to the project card: ${title}`,
  );
}

for (const article of registry) {
  assert.equal(article.published, true);
  assert.ok(
    Array.isArray(article.categories) &&
      article.categories.length > 0 &&
      article.categories.every((category) =>
        ["it", "pentest", "development"].includes(category),
      ),
    `Invalid categories for ${article.slug}`,
  );
  const source = await readFile(
    path.join(root, "content/medium/published", `${article.slug}.json`),
    "utf8",
  );
  const content = JSON.parse(source);
  assert.deepEqual(content.categories, article.categories);
  for (const category of article.categories) {
    assert.ok(
      writingListings[category].includes(
        `/experience/${category}/writing/${article.slug}`,
      ),
      `Wrong listing content for ${category}/${article.slug}`,
    );
    const articlePath = path.join(
      articleOutputRoot,
      category,
      "writing",
      article.slug,
      "index.html",
    );
    const html = await readFile(articlePath, "utf8");
    assert.ok(
      html.includes(article.title),
      `Missing title for ${article.slug}`,
    );
    assert.ok(
      html.includes(`<link rel="canonical" href="${article.canonicalUrl}"/>`),
      `Missing Medium canonical URL for ${article.slug}`,
    );
    assert.ok(
      html.includes(article.title),
      `Missing article title for ${article.slug}`,
    );
  }
}

const expectedRouteCount = registry.reduce(
  (count, article) => count + article.categories.length,
  0,
);
const builtArticlePages = await listFiles(articleOutputRoot).then((files) =>
  files.filter(
    (filePath) =>
      filePath.includes("/writing/") && filePath.endsWith("/index.html"),
  ),
);
assert.equal(
  builtArticlePages.length,
  expectedRouteCount,
  "Build contains an unexpected article route or omitted a category route",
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
  for (const category of article.categories) {
    assert.ok(
      sitemap.includes(
        `${origin}/experience/${category}/writing/${article.slug}`,
      ),
      `Sitemap omitted ${category}/${article.slug}`,
    );
  }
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
  `Verified ${registry.length} prerendered Medium pages, unknown-article 404, and ${projectImages.length} project preview images.`,
);
