import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import sanitizeHtml from "sanitize-html";

export const MEDIUM_FEED_URL = "https://medium.com/feed/@seifeldienahmad";
export const ARTICLE_SLUG_PATTERN =
  /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{12}(?:-[a-f0-9]{4,12})?$/;
export const PORTFOLIO_CATEGORIES = ["it", "pentest", "development"];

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

async function readHtmlLimited(response, maxBytes) {
  if (!response.body) {
    return null;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        return Buffer.concat(chunks).toString("utf8");
      }
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
}

async function fetchPublicMediumPage(articleUrl, fetchImpl, signal) {
  let url = articleUrl;
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const response = await fetchImpl(url, {
      redirect: "manual",
      signal,
      headers: { accept: "text/html,application/xhtml+xml" },
    });
    if (response.status < 300 || response.status >= 400) {
      return response;
    }

    const location = response.headers.get("location");
    if (!location || redirects === 3) {
      return null;
    }
    let redirectedUrl;
    try {
      redirectedUrl = new URL(location, url);
    } catch {
      return null;
    }
    const safeRedirect = safeMediumUrl(redirectedUrl.toString());
    if (!safeRedirect) {
      return null;
    }
    await response.body?.cancel();
    url = safeRedirect;
  }
  return null;
}

function canonicalLinkMatches(html, canonicalUrl) {
  for (const tag of html.matchAll(/<link\b[^>]*>/gi)) {
    const attributes = Object.fromEntries(
      [...tag[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(
        (match) => [
          match[1].toLowerCase(),
          (match[2] ?? match[3]).replace(/&amp;/gi, "&"),
        ],
      ),
    );
    if (
      attributes.rel?.toLowerCase().split(/\s+/).includes("canonical") &&
      safeMediumUrl(attributes.href)?.toString() === canonicalUrl
    ) {
      return true;
    }
  }
  return false;
}

export async function verifyMediumArticleAvailability(
  canonicalUrl,
  {
    fetchImpl = globalThis.fetch,
    timeoutMs = 15_000,
    maxHtmlBytes = 1024 * 1024,
  } = {},
) {
  const articleUrl = safeMediumUrl(canonicalUrl);
  if (!articleUrl || articleUrl.toString() !== canonicalUrl) {
    return { outcome: "ambiguous" };
  }

  let response;
  try {
    response = await fetchPublicMediumPage(
      articleUrl,
      fetchImpl,
      AbortSignal.timeout(timeoutMs),
    );
  } catch {
    return { outcome: "temporary_failure" };
  }
  if (!response) {
    return { outcome: "ambiguous" };
  }

  if (response.status === 404 || response.status === 410) {
    return { outcome: "not_found" };
  }
  if (response.status !== 200) {
    return { outcome: "temporary_failure" };
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!/text\/html/i.test(contentType)) {
    return { outcome: "ambiguous" };
  }

  let html;
  try {
    html = await readHtmlLimited(response, maxHtmlBytes);
  } catch {
    return { outcome: "temporary_failure" };
  }
  const soft404Marker =
    /\b(?:page (?:was )?not found|story (?:was )?(?:not found|removed|unavailable)|article (?:was )?(?:removed|unavailable)|content (?:is )?(?:removed|unavailable)|this (?:page|story|article) (?:doesn.?t exist|is unavailable|has been deleted|was removed))\b/i.test(
      html,
    ) ||
    /<title[^>]*>\s*(?:404|not found|page unavailable|story unavailable|medium)\s*(?:\||<\/title)/i.test(
      html,
    );
  const loginChallenge =
    /\b(?:sign in|log in|log in to medium|verify you.?re human|access restricted)\b/i.test(
      html,
    );
  if (soft404Marker && !loginChallenge) {
    return { outcome: "not_found" };
  }
  if (
    !html ||
    !canonicalLinkMatches(html, articleUrl.toString()) ||
    !/<article\b|data-post-id=|["']@type["']\s*:\s*["'](?:Article|BlogPosting)["']/i.test(
      html,
    )
  ) {
    return { outcome: "ambiguous" };
  }
  return { outcome: "available" };
}

export function reconcileArticleVerification(
  articleId,
  previous,
  verification,
  cycleId,
  now = new Date(),
) {
  if (verification.outcome === "available") {
    return { state: "published", record: null, confirmedRemoved: false };
  }

  if (verification.outcome === "not_found") {
    const confirmedRemovalObservations =
      previous?.lastOutcome === "not_found" && previous.lastCycleId !== cycleId
        ? previous.confirmedRemovalObservations + 1
        : previous?.lastOutcome === "not_found"
          ? previous.confirmedRemovalObservations
          : 1;
    if (confirmedRemovalObservations >= 2) {
      return { state: "unpublished", record: null, confirmedRemoved: true };
    }
    return {
      state: "pending_verification",
      record: {
        state: "pending_verification",
        confirmedRemovalObservations,
        lastOutcome: "not_found",
        lastCycleId: cycleId,
        lastCheckedAt: now.toISOString(),
      },
      confirmedRemoved: false,
    };
  }

  const state =
    verification.outcome === "ambiguous"
      ? "pending_verification"
      : "verification_failed";
  return {
    state,
    record: {
      state,
      confirmedRemovalObservations: 0,
      lastOutcome: verification.outcome,
      lastCycleId: cycleId,
      lastCheckedAt: now.toISOString(),
    },
    confirmedRemoved: false,
  };
}

function stripHtmlText(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;|&quot;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function classifyEvidence(text, patterns) {
  const evidence = [];
  let matches = 0;
  for (const pattern of patterns) {
    if (pattern.regex.test(text)) {
      matches += pattern.weight;
      evidence.push(pattern.label);
    }
  }
  return { matches, evidence: [...new Set(evidence)].slice(0, 8) };
}

export function classifyMediumArticle({
  title = "",
  excerpt = "",
  html = "",
  tags = [],
  confidenceThreshold = 0.6,
}) {
  const safeThreshold =
    Number.isFinite(confidenceThreshold) &&
    confidenceThreshold >= 0 &&
    confidenceThreshold <= 1
      ? confidenceThreshold
      : 0.6;
  const plainText = stripHtmlText(html);
  const combined = `${title} ${excerpt} ${plainText}`.toLowerCase();

  const genericPatterns = [
    /\b(?:completed?|earned?|achieved?|received?|passed|graduated|certified)\b.{0,80}\b(?:course|certif(?:icate|ication)|training|program|exam)\b/i,
    /\b(?:course|certif(?:icate|ication)|training|program)\b.{0,80}\b(?:completed?|earned?|achieved?|received?|passed|graduated)\b/i,
    /\b(?:thank you|thanks|excited to announce|proud to announce|personal update|taking a break|back again|milestone|new achievement)\b/i,
  ];
  const genericIntent = genericPatterns.some((pattern) =>
    pattern.test(combined),
  );

  const strongTechnicalPatterns = [
    /\b(?:implemented|built|developed|configured|installed|debugged|tested|automated|exploited|validated|mitigated|analyzed|enumerated|privilege escalation)\b/i,
    /\b(?:python|bash|javascript|typescript|java|api|nmap|wireshark|sql injection|metasploitable|active directory|windows server|linux|network|server|code|script)\b/i,
  ];
  const strongTechnicalCount = strongTechnicalPatterns.filter((pattern) =>
    pattern.test(combined),
  ).length;

  const itEvidence = [
    { regex: /\b(?:bios|uefi|firmware|cmos|secure boot|bootloader|boot configuration|boot order)\b/i, weight: 1.25, label: "BIOS, UEFI, firmware, or boot configuration" },
    { regex: /\b(?:install(?:ing|ed)?|reinstall(?:ing|ed)?|deploy(?:ing|ed)?)\b.{0,60}\b(?:windows|operating system|os|linux)\b|\b(?:windows|operating system|os|linux)\b.{0,60}\b(?:install(?:ation|ing|ed)?|reinstall(?:ation|ing|ed)?|deployment)\b/i, weight: 1.25, label: "Operating-system installation or deployment" },
    { regex: /\b(?:virtualbox|vmware|hyper-v|hypervisor|virtual machine|virtualization|vbox)\b/i, weight: 1.25, label: "Virtualization platform or hypervisor" },
    { regex: /\b(?:physical drive|physical disk|hard drive|solid.state drive|ssd|hdd|nvme|disk passthrough|raw disk|partition(?:ing)?|gpt|mbr|bootable usb|installation media)\b/i, weight: 1, label: "Physical storage, partitioning, or boot media" },
    { regex: /\b(?:hardware|firmware|driver|motherboard|storage controller|disk controller|device compatibility|boot failure|boot issue|startup repair)\b/i, weight: 1, label: "Hardware or low-level troubleshooting" },
    {
      regex:
        /\b(?:windows server|active directory|system administration|windows administration|linux administration)\b/i,
      weight: 1,
      label: "system administration",
    },
    {
      regex:
        /\b(?:it support|helpdesk|endpoint management|workstation|hardware troubleshooting|printer|client-site)\b/i,
      weight: 1,
      label: "IT support or endpoint administration",
    },
    {
      regex:
        /\b(?:network(?:ing)?|network infrastructure|server rack|tcp.?ip|dns|dhcp|voip|router|switch|firewall)\b/i,
      weight: 1,
      label: "network or infrastructure work",
    },
    {
      regex:
        /\b(?:configured|installed|deployed|troubleshoot(?:ed|ing)?|administration)\b/i,
      weight: 0.75,
      label: "technical configuration or troubleshooting",
    },
  ];
  const pentestEvidence = [
    {
      regex:
        /\b(?:penetration testing|pentest|offensive security|red team(?:ing)?|bug bounty)\b/i,
      weight: 1.25,
      label: "penetration testing or offensive security",
    },
    {
      regex:
        /\b(?:reconnaissance|enumeration|vulnerability assessment|exploitation|privilege escalation|validation|mitigation)\b/i,
      weight: 1,
      label: "offensive security methodology",
    },
    {
      regex:
        /\b(?:sql injection|wpa2|ctf|capture the flag|metasploitable|nmap|wireshark|burp suite|active directory attack)\b/i,
      weight: 1,
      label: "security testing tools or lab evidence",
    },
    {
      regex:
        /\b(?:lab report|write-up|walkthrough|exploit|payload|handshake capture)\b/i,
      weight: 0.75,
      label: "technical security write-up",
    },
  ];
  const developmentEvidence = [
    {
      regex:
        /\b(?:implemented|developed|built|software architecture|application|backend|frontend|api implementation)\b/i,
      weight: 1,
      label: "application implementation",
    },
    {
      regex:
        /\b(?:python|javascript|typescript|java|bash|c\+\+|golang|react|node\.js)\b/i,
      weight: 0.35,
      label: "programming language or framework",
    },
    {
      regex:
        /\b(?:script|source code|code block|debugging|software testing|unit test|automation tool|developer tool)\b/i,
      weight: 1,
      label: "code or software tooling",
    },
    {
      regex: /\b(?:github|repository|local llm|api|rag|tool orchestration)\b/i,
      weight: 0.5,
      label: "developer project infrastructure",
    },
  ];

  const it = classifyEvidence(combined, itEvidence);
  const pentest = classifyEvidence(combined, pentestEvidence);
  const development = classifyEvidence(combined, developmentEvidence);
  const scoreCategory = (result, max) => Math.min(1, result.matches / max);
  const confidence = {
    it: scoreCategory(it, 2.5),
    pentest: scoreCategory(pentest, 1.5),
    development: scoreCategory(development, 2),
  };

  const substantiveEvidenceCount =
    plainText.length > 300
      ? Math.min(
          5,
          it.evidence.length +
            pentest.evidence.length +
            development.evidence.length,
        )
      : 0;
  const genericAnnouncement =
    genericIntent &&
    strongTechnicalCount < 2 &&
    substantiveEvidenceCount < 3 &&
    !/lab|walkthrough|write-up|implementation|project|tool|automation|exploitation|privilege escalation/i.test(
      combined,
    );

  if (genericAnnouncement) {
    return {
      categories: [],
      classification: {
        status: "excluded",
        reason:
          "Generic personal, certification, or course announcement without substantive technical content",
      },
    };
  }

  const categories = PORTFOLIO_CATEGORIES.filter(
    (category) => confidence[category] >= safeThreshold,
  );
  if (categories.length === 0) {
    return {
      categories: [],
      classification: {
        status: "excluded",
        reason:
          "No category met the required substantive technical evidence threshold",
      },
    };
  }
  return {
    categories,
    classification: {
      status: "classified",
      confidence,
      evidence: {
        it: it.evidence,
        pentest: pentest.evidence,
        development: development.evidence,
      },
      reason: `Substantive technical article classified as ${categories.join(", ")}`,
    },
  };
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
