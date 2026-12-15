import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { PostasDirectory } from "@/components/PostasDirectory";
import { listPublicPostas } from "@/lib/efa-base-locations.functions";

const postasSearch = z.object({ base: z.string().uuid().optional().catch(undefined) });

export const Route = createFileRoute("/postas")({
  head: () => ({ meta: [{ title: "Postas sanitarias · Enfermería SeLIAR" }] }),
  validateSearch: (search) => postasSearch.parse(search),
  loader: () => listPublicPostas(),
  component: PostasPage,
});

function PostasPage() {
  const posts = Route.useLoaderData();
  const { base } = Route.useSearch();
  return <PostasDirectory posts={posts} selectedId={base} />;
}
