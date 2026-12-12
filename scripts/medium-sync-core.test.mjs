import test from "node:test";
import assert from "node:assert/strict";
import {
  parseMediumFeed,
  sanitizeArticleHtml,
  slugForArticle,
  uniqueArticleSlug,
} from "./medium-sync-core.mjs";

const publishedAt = "2026-10-12T10:00:00Z";
const feed = (items) =>
  `<?xml version="1.0"?><rss version="2.0"><channel>${items}</channel></rss>`;
const item = ({
  title = "Safe Article",
  id = "0123456789ab",
  content = "<p>Body</p>",
  link,
} = {}) => `
  <item>
    <title><![CDATA[${title}]]></title>
    <link>${link ?? `https://seifeldienahmad.medium.com/${title.toLowerCase().replaceAll(" ", "-")}-${id}`}</link>
    <pubDate>${publishedAt}</pubDate>
    <content:encoded><![CDATA[${content}]]></content:encoded>
  </item>`;

test("RSS imports only valid published Medium links and normalizes stable slugs", () => {
  const result = parseMediumFeed(feed(item()), {
    now: new Date("2026-12-01T00:00:00Z"),
  });
  assert.equal(result.articles.length, 1);
  assert.equal(result.articles[0].slug, "safe-article-0123456789ab");
  assert.equal(
    result.articles[0].canonicalUrl,
    "https://seifeldienahmad.medium.com/safe-article-0123456789ab",
  );
});

test("duplicate article IDs produce distinct deterministic slugs", () => {
  assert.notEqual(
    slugForArticle("Same title", "0123456789ab"),
    slugForArticle("Same title", "abcdef012345"),
  );
  assert.equal(
    slugForArticle("Same title", "0123456789ab"),
    "same-title-0123456789ab",
  );
});

test("slug collisions are resolved consistently without overwriting existing articles", () => {
  const firstUrl = "https://writer.medium.com/first-0123456789ab";
  const secondUrl = "https://writer.medium.com/second-0123456789ab";
  const owners = new Map([["same-title-0123456789ab", firstUrl]]);
  const result = uniqueArticleSlug(
    "same-title-0123456789ab",
    secondUrl,
    owners,
  );
  assert.notEqual(result, "same-title-0123456789ab");
  assert.equal(
    result,
    uniqueArticleSlug("same-title-0123456789ab", secondUrl, owners),
  );
  assert.match(
    result,
    /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{12}(?:-[a-f0-9]{4,12})$/,
  );
});

test("article slugs cannot contain traversal or encoded path characters", () => {
  const pattern = /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{12}(?:-[a-f0-9]{4,12})?$/;
  for (const value of [
    "../registry",
    "%2e%2e%2fsecret",
    "a/b",
    "javascript:alert(1)",
  ]) {
    assert.equal(pattern.test(value), false);
  }
});

test("malformed feed and invalid or future links are rejected safely", () => {
  assert.throws(() => parseMediumFeed("<rss><channel>"));
  assert.throws(
    () =>
      parseMediumFeed(
        feed(
          item({ link: "https://attacker.example/post-0123456789ab" }) +
            item({
              link: "https://medium.com/post-abcdef012345",
              title: "Future",
              id: "abcdef012345",
            }),
        ),
        { now: new Date("2026-10-01T00:00:00Z") },
      ),
    /no valid public articles/,
  );
});

test("sanitizer removes executable HTML, handlers, unsafe URLs and embeds", () => {
  const clean = sanitizeArticleHtml(`
    <script>alert(1)</script>
    <img src="x" onerror="alert(1)">
    <img src="data:image/svg+xml,<svg onload=alert(1)>">
    <a href="javascript:alert(1)">click</a>
    <a href="//attacker.example/path">protocol-relative</a>
    <a href="https://127.0.0.1/private">loopback</a>
    <img src="https://localhost/image.png">
    <svg onload="alert(1)"><script>alert(1)</script></svg>
    <iframe src="javascript:alert(1)"></iframe>
    <a href="https://medium.com/safe">safe link</a>
  `);
  assert.doesNotMatch(
    clean,
    /<script|<svg|<iframe|onerror|onload|javascript:|data:|src="x"|attacker\.example/i,
  );
  assert.doesNotMatch(clean, /127\.0\.0\.1|localhost/i);
  assert.match(clean, /href="https:\/\/medium\.com\/safe"/);
  assert.match(clean, /safe link/);
});

test("sanitizer preserves article structure, safe images, captions, and code", () => {
  const clean = sanitizeArticleHtml(`
    <h2>Heading</h2><figure><img src="https://miro.medium.com/image.jpg" alt="Diagram">
    <figcaption>Caption</figcaption></figure><pre><code>printf safe</code></pre>
    <blockquote><p>Quote</p></blockquote>
  `);
  assert.match(clean, /<h2>Heading<\/h2>/);
  assert.match(
    clean,
    /<img src="https:\/\/miro\.medium\.com\/image\.jpg" alt="Diagram"/,
  );
  assert.match(clean, /<figcaption>Caption<\/figcaption>/);
  assert.match(clean, /<pre><code>printf safe<\/code><\/pre>/);
  assert.match(clean, /<blockquote><p>Quote<\/p><\/blockquote>/);
});
