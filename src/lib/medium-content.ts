import registry from "../../content/medium/registry.json";

export interface MediumArticleMetadata {
  published: boolean;
  id: string;
  slug: string;
  canonicalUrl: string;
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

export function getPublishedArticle(
  slug: string,
): MediumArticleMetadata | null {
  if (!articleSlugPattern.test(slug)) {
    return null;
  }
  return articlesBySlug.get(slug) ?? null;
}

export function getPublishedArticles(): MediumArticleMetadata[] {
  return publishedArticles;
}
