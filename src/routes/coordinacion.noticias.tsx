import { createFileRoute, useRouter } from "@tanstack/react-router";
import { NewsAdmin } from "@/components/NewsAdmin";
import { getNewsAdmin } from "@/lib/news.functions";

export const Route = createFileRoute("/coordinacion/noticias")({
  loader: () => getNewsAdmin(),
  component: NewsAdminPage,
});

function NewsAdminPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  return <NewsAdmin {...data} onSaved={() => router.invalidate()} />;
}
