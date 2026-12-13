import registry from "../../content/medium/registry.json";

export interface MediumArticleMetadata {
  published: boolean;
  id: string;
  slug: string;
  canonicalUrl: string;
  categories: ("it" | "pentest" | "development")[];
  title: string;
  excerpt: string;
  publishedAt: string;
  readingTimeMinutes: number | null;
  tags: string[];
  thumbnail: string | null;
}

export interface MediumArticle extends MediumArticleMetadata {
  html: string;
  contentHash: string;
  contentComplete: boolean;
}

const articleSlugPattern =
  /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{12}(?:-[a-f0-9]{4,12})?$/;
const publishedArticles = (registry as MediumArticleMetadata[]).filter(
  (article) => article.published === true,
);
const articlesBySlug = new Map(
  publishedArticles.map((article) => [article.slug, article]),
);

const articleModules = import.meta.glob<MediumArticle>(
  "../../content/medium/published/*.json",
  { import: "default" },
);

export async function loadMediumArticleForCategory(
  slug: string,
  category: "it" | "pentest" | "development",
): Promise<MediumArticle | null> {
  if (!articleSlugPattern.test(slug)) {
    return null;
  }
  const metadata = getPublishedArticle(slug, category);
  if (!metadata) {
    return null;
  }
  const modulePath = `../../content/medium/published/${metadata.slug}.json`;
  const loadArticle = articleModules[modulePath];
  if (!loadArticle) {
    return null;
  }
  const article = await loadArticle();
  if (
    article.slug !== metadata.slug ||
    article.id !== metadata.id ||
    article.canonicalUrl !== metadata.canonicalUrl ||
    !article.categories.includes(category)
  ) {
    return null;
  }
  return article;
}

export function getPublishedArticle(
  slug: string,
  category?: "it" | "pentest" | "development",
): MediumArticleMetadata | null {
  if (!articleSlugPattern.test(slug)) {
    return null;
  }
  const article = articlesBySlug.get(slug) ?? null;
  if (!article) return null;
  if (category && !article.categories.includes(category)) return null;
  return article;
}

export function getPublishedArticles(
  category?: "it" | "pentest" | "development",
): MediumArticleMetadata[] {
  if (!category) return publishedArticles;
  return publishedArticles.filter((article) =>
    article.categories.includes(category),
  );
}
