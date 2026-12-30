import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { ArrowLeft } from "lucide-react";
import { NewsArticleView } from "@/components/News";
import { NewsShare } from "@/components/NewsShare";
import { WorkflowHeader } from "@/components/WorkflowHeader";
import { WorkflowShell } from "@/components/WorkflowShell";
import { newsSchemas } from "@/lib/news";
import { newsStoryMeta } from "@/lib/news-share";
import { getNewsArticle } from "@/lib/news.functions";

/** Link previews need whole addresses, also when the page is drawn on the server. */
const siteOrigin = createIsomorphicFn()
  .server(() => getRequestUrl().origin)
  .client(() => window.location.origin);

export const Route = createFileRoute("/noticias/$newsId")({
  loader: async ({ params }) => {
    // The story's link; older links carry its id.
    const data = { ref: params.newsId };
    if (!newsSchemas.article.safeParse(data).success) throw notFound();
    const post = await getNewsArticle({ data });
    if (!post) throw notFound();
    return { post, origin: siteOrigin() };
  },
  head: ({ loaderData }) => ({ meta: newsStoryMeta(loaderData?.post, loaderData?.origin ?? "") }),
  notFoundComponent: () => (
    <NewsShell>
      <p>Esta noticia no existe o ya no está publicada.</p>
    </NewsShell>
  ),
  component: NewsArticlePage,
});

function NewsShell({ children }: { children: React.ReactNode }) {
  return (
    <WorkflowShell
      contentWidth="narrow"
      surface="neutral"
      header={
        <WorkflowHeader
          contentWidth="narrow"
          eyebrow=""
          title="Noticias"
          description=""
          hideDesktopTitle
        />
      }
    >
      <div className="space-y-4 pb-10">
        <Link
          to="/noticias"
          className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Todas las noticias
        </Link>
        {children}
      </div>
    </WorkflowShell>
  );
}

function NewsArticlePage() {
  const { post } = Route.useLoaderData();
  return (
    <NewsShell>
      <NewsArticleView post={post} />
      <NewsShare story={post} />
    </NewsShell>
  );
}
