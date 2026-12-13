import type { MediumArticle } from "../lib/medium-content";

type ArticleCategory = "it" | "pentest" | "development";

const categoryNames: Record<ArticleCategory, string> = {
  it: "IT",
  pentest: "Pentesting",
  development: "Development",
};

export function MediumArticlePage({
  article,
  category,
}: {
  article: MediumArticle;
  category: ArticleCategory;
}) {
  const publishedDate = new Date(article.publishedAt).toLocaleDateString("en", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="border-b border-white/5 bg-bg/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <a
            href={`/experience/${category}#writing`}
            className="font-mono text-[0.72rem] uppercase tracking-[0.14em] text-red-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-brand"
          >
            ← {categoryNames[category]} Writing
          </a>
          <span className="font-mono text-[0.7rem] uppercase tracking-[0.14em] text-text-dim">
            Article
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-16">
        <article>
          <header className="border-b border-white/10 pb-8">
            <p className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-red-brand">
              {categoryNames[category]} Writing
            </p>
            <h1 className="mt-3 font-display text-3xl font-bold leading-tight tracking-[0.02em] sm:text-4xl">
              {article.title}
            </h1>
            <p className="mt-4 max-w-3xl text-base leading-7 text-text-dim">
              {article.excerpt}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[0.68rem] uppercase tracking-[0.1em] text-text-dim">
              <time dateTime={article.publishedAt}>{publishedDate}</time>
              {article.readingTimeMinutes && (
                <span>{article.readingTimeMinutes} min read</span>
              )}
              <a
                href={article.canonicalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-red-brand underline underline-offset-4 hover:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-brand"
              >
                View original on Medium
              </a>
            </div>
            {article.categories.length > 0 && (
              <ul
                aria-label="Article portfolio categories"
                className="mt-5 flex flex-wrap gap-2"
              >
                {article.categories.map((label) => (
                  <li
                    key={label}
                    className="border border-white/10 px-2 py-1 font-mono text-[0.62rem] uppercase tracking-[0.07em] text-text-dim"
                  >
                    {categoryNames[label]}
                  </li>
                ))}
              </ul>
            )}
          </header>

          <div
            className="medium-article-content py-8 text-[1rem] leading-8 text-text/90 sm:py-10 [&_a]:text-red-brand [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:my-6 [&_blockquote]:border-l-2 [&_blockquote]:border-red-brand/60 [&_blockquote]:pl-5 [&_blockquote]:italic [&_code]:rounded [&_code]:bg-white/5 [&_code]:px-1.5 [&_code]:py-0.5 [&_figure]:my-7 [&_figcaption]:mt-2 [&_figcaption]:text-center [&_figcaption]:text-sm [&_h1]:mb-4 [&_h1]:mt-9 [&_h1]:font-display [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:mb-4 [&_h2]:mt-9 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mb-3 [&_h3]:mt-7 [&_h3]:font-display [&_h3]:text-lg [&_h3]:font-semibold [&_h4]:mb-2 [&_h4]:mt-6 [&_h4]:font-display [&_h4]:font-semibold [&_hr]:my-8 [&_hr]:border-white/15 [&_img]:mx-auto [&_img]:h-auto [&_img]:max-w-full [&_li]:my-1 [&_ol]:my-5 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-5 [&_pre]:my-6 [&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:bg-black/40 [&_pre]:p-4 [&_table]:my-6 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-white/15 [&_td]:p-2 [&_th]:border [&_th]:border-white/15 [&_th]:p-2 [&_th]:text-left [&_ul]:my-5 [&_ul]:list-disc [&_ul]:pl-6"
            dangerouslySetInnerHTML={{ __html: article.html }}
          />

          <footer className="border-t border-white/10 pt-6">
            <a
              href={`/experience/${category}#writing`}
              className="font-mono text-[0.7rem] uppercase tracking-[0.1em] text-red-brand hover:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-brand"
            >
              ← Back to {categoryNames[category]} writing
            </a>
          </footer>
        </article>
      </main>
    </div>
  );
}
