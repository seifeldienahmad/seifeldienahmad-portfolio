import { createFileRoute, notFound } from "@tanstack/react-router";
import { MediumArticlePage } from "../../../../components/MediumArticlePage";
import { loadMediumArticleForCategory } from "../../../../lib/medium-content";

export const Route = createFileRoute("/experience/development/writing/$slug")({
  loader: async ({ params }) => {
    const article = await loadMediumArticleForCategory(
      params.slug,
      "development",
    );
    if (!article) throw notFound();
    return { article };
  },
  head: ({ loaderData }) => {
    const { article } = loaderData!;
    return {
      meta: [
        { title: `${article.title} | 0xdaphantom` },
        { name: "description", content: article.excerpt },
        { property: "og:type", content: "article" },
        { property: "og:title", content: article.title },
        { property: "og:description", content: article.excerpt },
        { property: "og:url", content: article.canonicalUrl },
      ],
      links: [{ rel: "canonical", href: article.canonicalUrl }],
    };
  },
  component: DevelopmentArticlePage,
});

function DevelopmentArticlePage() {
  const { article } = Route.useLoaderData();
  return <MediumArticlePage article={article} category="development" />;
}
