import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { NewsArticleView } from "@/components/News";
import { WorkflowHeader } from "@/components/WorkflowHeader";
import { WorkflowShell } from "@/components/WorkflowShell";
import { getNewsArticle } from "@/lib/news.functions";

export const Route = createFileRoute("/noticias/$newsId")({
  loader: async ({ params }) => {
    if (!z.string().uuid().safeParse(params.newsId).success) throw notFound();
    const post = await getNewsArticle({ data: { id: params.newsId } });
    if (!post) throw notFound();
    return post;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Noticia"} · SeLIAR Enfermería` },
      ...(loaderData?.summary ? [{ name: "description", content: loaderData.summary }] : []),
    ],
  }),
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
  return (
    <NewsShell>
      <NewsArticleView post={Route.useLoaderData()} />
    </NewsShell>
  );
}
