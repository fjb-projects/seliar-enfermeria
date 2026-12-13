import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";

export const Route = createFileRoute("/postas")({
  head: () => ({ meta: [{ title: "Postas sanitarias · Enfermería SeLIAR" }] }),
  component: PostasPage,
});

function PostasPage() {
  return (
    <main className="workflow-background min-h-screen">
      <div className="mx-auto w-full max-w-lg px-4 pb-24 pt-4 sm:px-5 sm:pt-6">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Volver al inicio
        </Link>
        <h1 className="mt-3 font-display text-2xl font-bold text-foreground sm:text-3xl">
          Postas sanitarias
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Todavía no hay ubicaciones publicadas.
        </p>
      </div>
    </main>
  );
}
