import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import sanitizeHtml from "sanitize-html";

export const MEDIUM_FEED_URL = "https://medium.com/feed/@seifeldienahmad";
export const ARTICLE_SLUG_PATTERN =
  /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{12}(?:-[a-f0-9]{4,12})?$/;

const parser = new XMLParser({
  ignoreAttributes: true,
  processEntities: false,
  trimValues: true,
});

function isSafeHttpsUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    const hostname = url.hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, "")
      .replace(/\.$/, "");
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      hostname.includes(".") &&
      !isIP(hostname) &&
      !/(\.localhost|\.local|\.internal|\.test|\.invalid|\.example)$/.test(
        hostname,
      )
    );
  } catch {
    return false;
  }
}

const sanitizerOptions = {
  allowedTags: [
    "p",
    "h1",
    "h2",
    "h3",
    "h4",
    "strong",
    "b",
    "em",
    "i",
    "ul",
    "ol",
    "li",
    "blockquote",
    "pre",
    "code",
    "a",
    "img",
    "figure",
    "figcaption",
    "hr",
    "br",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
  ],
  allowedAttributes: {
    a: ["href", "title"],
    img: ["src", "alt", "title", "width", "height"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
    code: ["class"],
    pre: ["class"],
  },
  allowedSchemes: ["https"],
  allowedSchemesAppliedToAttributes: ["href", "src"],
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  transformTags: {
    a: (tagName, attributes) => {
      if (
        attributes.href &&
        !attributes.href.startsWith("#") &&
        !isSafeHttpsUrl(attributes.href)
      ) {
        delete attributes.href;
      }
      return { tagName, attribs: attributes };
    },
    img: (tagName, attributes) => {
      if (!attributes.src || !isSafeHttpsUrl(attributes.src)) {
        delete attributes.src;
      }
      return { tagName, attribs: attributes };
    },
  },
};

function text(value) {
  if (typeof value === "string" || typeof value === "number") {
    return String(value).trim();
  }
  if (value && typeof value === "object" && "#text" in value) {
    return text(value["#text"]);
  }
  return "";
}

function safeMediumUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      !(url.hostname === "medium.com" || url.hostname.endsWith(".medium.com"))
    ) {
      return null;
    }

    url.search = "";
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

function stableArticleId(canonicalUrl) {
  const storyId = new URL(canonicalUrl).pathname.match(
    /-([a-f0-9]{12})$/i,
  )?.[1];
  return (
    storyId ??
    createHash("sha256").update(canonicalUrl).digest("hex").slice(0, 12)
  ).toLowerCase();
}

export function slugForArticle(title, stableId) {
  const titleSlug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72)
    .replace(/-+$/g, "");
  const slug = `${titleSlug || "article"}-${stableId.toLowerCase()}`;

  if (!ARTICLE_SLUG_PATTERN.test(slug)) {
    throw new Error("Generated an invalid Medium article slug");
  }
  return slug;
}

export function uniqueArticleSlug(slug, canonicalUrl, slugOwners) {
  const owner = slugOwners.get(slug);
  if (!owner || owner === canonicalUrl) {
    return slug;
  }

  const collisionId = createHash("sha256").update(canonicalUrl).digest("hex");
  for (let length = 4; length <= 12; length += 2) {
    const candidate = `${slug}-${collisionId.slice(0, length)}`;
    if (
      !slugOwners.has(candidate) ||
      slugOwners.get(candidate) === canonicalUrl
    ) {
      return candidate;
    }
  }
  throw new Error(
    "Unable to resolve a deterministic Medium article slug collision",
  );
}

export function sanitizeArticleHtml(html) {
  return sanitizeHtml(html, sanitizerOptions);
}

function plainText(html) {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|h[1-6]|li|blockquote|figcaption|pre)>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function canonicalize(item) {
  const url = safeMediumUrl(text(item.link));
  if (!url || !url.pathname || url.pathname === "/") {
    return null;
  }
  return url.toString();
}

function categoriesOf(item) {
  const categories =
    item.category == null
      ? []
      : Array.isArray(item.category)
        ? item.category
        : [item.category];

  return [...new Set(categories.map(text).filter(Boolean))].slice(0, 8);
}

function metadataFromItem(item, now) {
  const title = text(item.title);
  const canonicalUrl = canonicalize(item);
  const publishedAt = text(item.pubDate);
  const date = new Date(publishedAt);

  if (
    !title ||
    !canonicalUrl ||
    !publishedAt ||
    Number.isNaN(date.getTime()) ||
    date.getTime() > now.getTime() + 5 * 60 * 1000
  ) {
    return null;
  }

  const stableId = stableArticleId(canonicalUrl);
  const slug = slugForArticle(title, stableId);
  const sourceHtml = text(item["content:encoded"]) || text(item.description);
  const html = sanitizeArticleHtml(sourceHtml);
  const words = plainText(html).split(/\s+/).filter(Boolean).length;
  const excerpt =
    plainText(html).slice(0, 240) || "Read the article on Medium.";
  const thumbnail = html.match(/<img\b[^>]*\bsrc="([^"]+)"/i)?.[1] ?? null;

  return {
    article: {
      id: stableId,
      slug,
      canonicalUrl,
      title,
      excerpt,
      publishedAt: date.toISOString(),
      readingTimeMinutes: words ? Math.max(1, Math.ceil(words / 220)) : null,
      tags: categoriesOf(item),
      thumbnail,
      contentComplete: Boolean(html),
      html:
        html ||
        `<p>Full article content is not available in the public feed. <a href="${canonicalUrl}">Read it on Medium</a>.</p>`,
      contentHash: createHash("sha256").update(html).digest("hex"),
    },
  };
}

export function parseMediumFeed(xml, { now = new Date() } = {}) {
  if (typeof xml !== "string" || !xml.trim()) {
    throw new Error("Medium RSS response was empty");
  }
  if (Buffer.byteLength(xml, "utf8") > 5 * 1024 * 1024) {
    throw new Error("Medium RSS response exceeded the 5 MiB limit");
  }

  const validation = XMLValidator.validate(xml);
  if (validation !== true) {
    throw new Error(
      `Medium RSS response was malformed: ${validation.err?.msg ?? "invalid XML"}`,
    );
  }

  const feed = parser.parse(xml);
  const items = feed?.rss?.channel?.item;
  if (items == null) {
    throw new Error("Medium RSS response did not contain RSS items");
  }

  const candidates = Array.isArray(items) ? items : [items];
  const articlesByUrl = new Map();
  let skipped = 0;
  for (const item of candidates) {
    try {
      const normalized = metadataFromItem(item, now);
      if (!normalized) {
        skipped += 1;
        continue;
      }
      articlesByUrl.set(normalized.article.canonicalUrl, normalized.article);
    } catch {
      skipped += 1;
    }
  }

  if (candidates.length > 0 && articlesByUrl.size === 0) {
    throw new Error("Medium RSS contained no valid public articles");
  }

  return { articles: [...articlesByUrl.values()], skipped };
}
