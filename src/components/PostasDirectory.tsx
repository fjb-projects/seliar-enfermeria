import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, Search, X } from "lucide-react";
import { PostaCard } from "@/components/PostaCard";
import { Input } from "@/components/ui/input";
import { filterPostas, sortPostas, type PublicPosta } from "@/lib/efa-base-location";

const backLinkClass =
  "inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-semibold text-[var(--posta-ink)] transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--posta-ink)] motion-reduce:transition-none";

const secondaryButtonClass =
  "inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-[var(--posta-line)] bg-card px-4 text-sm font-semibold text-[var(--posta-ink)] transition-colors hover:bg-[var(--posta-canvas)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--posta-ink)] motion-reduce:transition-none";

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
      <button type="button" className={secondaryButtonClass} onClick={() => void copy()}>
        Copiar enlace
      </button>
      <p role="status" className="mt-1 text-sm text-muted-foreground">
        {message}
      </p>
    </div>
  );
}

/** Animates the reorder when supported; reduced motion and older browsers update instantly. */
function withViewTransition(update: () => void) {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("startViewTransition" in document)) return update();
  document.startViewTransition(() => flushSync(update));
}

function postsLabel(shown: number, total: number) {
  if (shown !== total) return `${shown} de ${total} postas`;
  return total === 1 ? "1 posta publicada" : `${total} postas publicadas`;
}

function PostasList({ posts }: { posts: PublicPosta[] }) {
  const [query, setQuery] = useState("");
  const [intro, setIntro] = useState(true);
  const sorted = useMemo(() => sortPostas(posts), [posts]);
  const shown = useMemo(() => filterPostas(sorted, query), [sorted, query]);

  useEffect(() => {
    const timer = window.setTimeout(() => setIntro(false), 1400);
    return () => window.clearTimeout(timer);
  }, []);

  const search = (next: string) => withViewTransition(() => setQuery(next));

  return (
    <>
      <header className="mt-2">
        <h1 className="font-display text-3xl font-bold leading-tight text-[var(--posta-ink)]">
          Postas sanitarias
        </h1>
        <p aria-live="polite" className="mt-1 text-sm text-muted-foreground">
          {posts.length ? postsLabel(shown.length, posts.length) : "Ubicaciones y cómo llegar."}
        </p>
        {posts.length > 1 && (
          <div className="relative mt-4 max-w-md">
            <label htmlFor="postas-search" className="sr-only">
              Buscar posta
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="postas-search"
              type="search"
              autoComplete="off"
              placeholder="Busca por móvil o calle"
              value={query}
              onChange={(event) => search(event.target.value)}
              className="min-h-12 rounded-xl border-[var(--posta-line)] bg-card pl-9 pr-11 text-base text-foreground placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => search("")}
                className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-black/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-[var(--posta-ink)]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </header>

      {!posts.length ? (
        <p className="mt-5 rounded-2xl border border-[var(--posta-line)] bg-card p-4 text-sm leading-6 text-muted-foreground">
          Todavía no hay ubicaciones publicadas.
        </p>
      ) : shown.length ? (
        <ol
          data-intro={intro || undefined}
          className="mt-5 grid grid-cols-1 gap-4 min-[600px]:grid-cols-2 lg:grid-cols-3"
        >
          {shown.map((post, index) => (
            <li
              key={post.id}
              className="posta-item"
              style={
                {
                  "--posta-index": index,
                  viewTransitionName: `posta-${post.id}`,
                } as CSSProperties
              }
            >
              <PostaCard post={post} index={index} />
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-5 max-w-md rounded-2xl border border-[var(--posta-line)] bg-card p-4">
          <p className="text-sm text-foreground">Ninguna posta coincide con «{query.trim()}».</p>
          <button
            type="button"
            className={`mt-3 ${secondaryButtonClass}`}
            onClick={() => search("")}
          >
            Ver todas las postas
          </button>
        </div>
      )}
    </>
  );
}

function PostaDetail({ post }: { post: PublicPosta | undefined }) {
  if (!post) {
    return (
      <div className="mt-2 max-w-md rounded-2xl border border-[var(--posta-line)] bg-card p-4">
        <h1 className="font-display text-2xl font-bold text-[var(--posta-ink)]">
          Postas sanitarias
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">Esta posta no está disponible.</p>
      </div>
    );
  }
  return (
    <div className="mt-2 max-w-md">
      <PostaCard post={post} index={0} detail>
        <SharePosta key={post.id} />
      </PostaCard>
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
  return (
    <main className="postas-surface min-h-screen bg-[var(--posta-canvas)]">
      <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-3 sm:px-6 sm:pt-5">
        {selectedId ? (
          <Link to="/postas" search={{ base: undefined }} className={backLinkClass}>
            <ChevronLeft className="size-4" aria-hidden="true" /> Todas las postas
          </Link>
        ) : (
          <Link to="/" className={backLinkClass}>
            <ChevronLeft className="size-4" aria-hidden="true" /> Volver al inicio
          </Link>
        )}
        {selectedId ? (
          <PostaDetail post={posts.find((post) => post.id === selectedId)} />
        ) : (
          <PostasList posts={posts} />
        )}
      </div>
    </main>
  );
}
