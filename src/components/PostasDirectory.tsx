import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { mapsDirectionsUrl, type PublicPosta } from "@/lib/efa-base-location";

function PostaDetails({ post }: { post: PublicPosta }) {
  const directions = mapsDirectionsUrl(post.latitude, post.longitude);
  return (
    <>
      {post.address && (
        <p className="mt-1 break-words text-sm text-muted-foreground">{post.address}</p>
      )}
      {directions && (
        <Button asChild variant="outline" className="mt-3 min-h-11">
          <a href={directions} target="_blank" rel="noreferrer">
            Cómo llegar <ExternalLink aria-hidden="true" />
          </a>
        </Button>
      )}
    </>
  );
}

function SharePosta() {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setMessage("Enlace copiado.");
    } catch {
      setMessage("No se pudo copiar. Copia el enlace desde la barra del navegador.");
    }
  }

  return (
    <div className="mt-3">
      <Button type="button" variant="outline" className="min-h-11" onClick={() => void copy()}>
        Copiar enlace
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </div>
  );
}

export function PostasDirectory({
  posts,
  selectedId,
}: {
  posts: PublicPosta[];
  selectedId?: string | undefined;
}) {
  const selected = posts.find((post) => post.id === selectedId);
  return (
    <main className="workflow-background min-h-screen">
      <div className="mx-auto w-full max-w-lg px-4 pb-24 pt-4 sm:px-5 sm:pt-6">
        {selectedId ? (
          <Link
            to="/postas"
            search={{ base: undefined }}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold hover:bg-muted"
          >
            <ChevronLeft className="size-4" aria-hidden="true" /> Todas las postas
          </Link>
        ) : (
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold hover:bg-muted"
          >
            <ChevronLeft className="size-4" aria-hidden="true" /> Volver al inicio
          </Link>
        )}
        <h1 className="mt-3 font-display text-2xl font-bold text-foreground sm:text-3xl">
          {selected?.name ?? "Postas sanitarias"}
        </h1>
        {selected ? (
          <>
            <PostaDetails post={selected} />
            <SharePosta key={selected.id} />
          </>
        ) : selectedId ? (
          <p className="mt-2 text-sm text-muted-foreground">Esta posta no está disponible.</p>
        ) : posts.length ? (
          <ul className="mt-3 divide-y rounded-xl border bg-card px-4 text-card-foreground">
            {posts.map((post) => (
              <li key={post.id} className="py-4">
                <h2 className="font-display text-lg font-semibold">
                  <Link
                    to="/postas"
                    search={{ base: post.id }}
                    className="underline-offset-4 hover:underline"
                  >
                    {post.name}
                  </Link>
                </h2>
                <PostaDetails post={post} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Todavía no hay ubicaciones publicadas.
          </p>
        )}
      </div>
    </main>
  );
}
