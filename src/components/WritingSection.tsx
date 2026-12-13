import {
  getPublishedArticles,
  type MediumArticleMetadata,
} from "../lib/medium-content";

type ArticleCategory = "it" | "pentest" | "development";

const categoryNames: Record<ArticleCategory, string> = {
  it: "IT",
  pentest: "Penetration Testing",
  development: "Software Development",
};

export function WritingSection({ category }: { category: ArticleCategory }) {
  const articles = getPublishedArticles(category);

  return (
    <section
      id="writing"
      aria-labelledby={`${category}-writing-title`}
      className="border-t border-white/10 py-10"
    >
      <div className="mb-6">
        <p className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-red-brand">
          Technical writing
        </p>
        <h2
          id={`${category}-writing-title`}
          className="mt-2 font-display text-2xl font-semibold uppercase tracking-[0.04em] sm:text-3xl"
        >
          {categoryNames[category]} Writing
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-text-dim">
          Public Medium articles classified for this experience area.
        </p>
      </div>

      {articles.length > 0 ? (
        <div className="space-y-4">
          {articles.map((article) => (
            <ArticleCard
              key={article.id}
              article={article}
              category={category}
            />
          ))}
        </div>
      ) : (
        <p className="border border-white/8 bg-bg-panel p-5 text-sm leading-7 text-text-dim">
          No public articles are available for this category right now.
        </p>
      )}
    </section>
  );
}

function ArticleCard({
  article,
  category,
}: {
  article: MediumArticleMetadata;
  category: ArticleCategory;
}) {
  return (
    <a
      href={`/experience/${category}/writing/${article.slug}`}
      className="group grid overflow-hidden border border-white/8 bg-bg-panel transition-colors hover:border-red-brand/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-brand md:grid-cols-[minmax(12rem,0.8fr)_1.2fr]"
    >
      {article.thumbnail ? (
        <img
          src={article.thumbnail}
          alt={`Cover image for ${article.title}`}
          loading="lazy"
          className="h-48 w-full bg-black/30 object-cover md:h-full md:min-h-52"
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex h-40 items-center justify-center bg-black/30 font-mono text-xs uppercase tracking-[0.16em] text-text-dim md:h-full md:min-h-52"
        >
          Medium Article
        </div>
      )}
      <div className="flex flex-col p-5 sm:p-6">
        <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[0.65rem] uppercase tracking-[0.1em] text-text-dim">
          <time dateTime={article.publishedAt}>
            {new Date(article.publishedAt).toLocaleDateString("en", {
              year: "numeric",
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            })}
          </time>
          {article.readingTimeMinutes && (
            <span>{article.readingTimeMinutes} min read</span>
          )}
        </div>
        <h3 className="mt-3 font-display text-lg font-semibold leading-snug text-text transition-colors group-hover:text-red-brand sm:text-xl">
          {article.title}
        </h3>
        <p className="mt-3 line-clamp-3 text-sm leading-7 text-text-dim">
          {article.excerpt}
        </p>
        <ul
          aria-label="Article portfolio categories"
          className="mt-4 flex flex-wrap gap-2"
        >
          {article.categories.map((label) => (
            <li
              key={label}
              className="border border-white/10 px-2 py-1 font-mono text-[0.6rem] uppercase tracking-[0.07em] text-text-dim"
            >
              {categoryNames[label]}
            </li>
          ))}
        </ul>
      </div>
    </a>
  );
}
