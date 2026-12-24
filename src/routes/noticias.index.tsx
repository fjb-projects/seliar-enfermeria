import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { NewsList } from "@/components/News";
import { WorkflowHeader } from "@/components/WorkflowHeader";
import { WorkflowShell } from "@/components/WorkflowShell";
import { getNewsPage } from "@/lib/news.functions";

export const Route = createFileRoute("/noticias/")({
  validateSearch: z.object({
    pagina: z.coerce.number().int().min(1).max(1000).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ page: search.pagina ?? 1 }),
  loader: ({ deps }) => getNewsPage({ data: { page: deps.page } }),
  head: () => ({ meta: [{ title: "Noticias · SeLIAR Enfermería" }] }),
  component: NewsIndex,
});

const pageLink =
  "inline-flex min-h-11 items-center rounded-md border bg-card px-4 text-sm font-bold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function NewsIndex() {
  const { posts, hasMore } = Route.useLoaderData();
  const { page } = Route.useLoaderDeps();
  return (
    <WorkflowShell
      contentWidth="narrow"
      surface="neutral"
      header={
        <WorkflowHeader
          contentWidth="narrow"
          eyebrow=""
          title="Noticias"
          description="Novedades del equipo de enfermería."
        />
      }
    >
      <div className="space-y-6 pb-10">
        {posts.length ? (
          <NewsList posts={posts} />
        ) : (
          <p className="text-muted-foreground">
            {page > 1 ? "No hay más noticias." : "Todavía no hay noticias publicadas."}
          </p>
        )}
        {(page > 1 || hasMore) && (
          <nav aria-label="Páginas de noticias" className="flex justify-between gap-3">
            {page > 1 && (
              <Link to="/noticias" search={{ pagina: page - 1 }} className={pageLink}>
                Más recientes
              </Link>
            )}
            {hasMore && (
              <Link to="/noticias" search={{ pagina: page + 1 }} className={`${pageLink} ml-auto`}>
                Anteriores
              </Link>
            )}
          </nav>
        )}
      </div>
    </WorkflowShell>
  );
}
