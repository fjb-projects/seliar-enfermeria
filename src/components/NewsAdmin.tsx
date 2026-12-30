import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { NewsArticleView, NewsBadges, NewsCategoryBadge } from "@/components/News";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  formatNewsDate,
  NEWS_CATEGORY_COLORS,
  NEWS_COLOR_LABELS,
  NEWS_LIMITS,
  newsPhotoUrl,
  type AdminNewsPost,
  type NewsCategory,
  type NewsCategoryColor,
  type NewsStatus,
  type SaveNewsPost,
} from "@/lib/news";
import { saveNewsCategory, saveNewsPost, uploadNewsPhoto } from "@/lib/news.functions";
import { shrinkPhoto } from "@/lib/news-photo";

const statusLabels: Record<NewsStatus, string> = {
  draft: "Borrador",
  published: "Publicada",
  archived: "Archivada",
};
const selectClass =
  "block min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm";
// The decorative logo paints over unpositioned content: `relative` keeps the button colors true.
const mainAction =
  "relative min-h-11 bg-indigo-400 text-slate-950 hover:bg-indigo-300 hover:text-slate-950";
const otherAction = "relative min-h-11";
const failure = (error: unknown) =>
  error instanceof Error && error.message
    ? error.message
    : "No se pudo guardar. Vuelve a intentarlo.";

type Draft = Omit<SaveNewsPost, "status">;

const emptyDraft = (): Draft => ({
  id: crypto.randomUUID(),
  version: 0,
  title: "",
  subtitle: "",
  summary: "",
  body: "",
  categoryId: null,
  photoId: null,
  important: false,
  pinned: false,
});
const toDraft = (post: AdminNewsPost): Draft => ({
  id: post.id,
  version: post.version,
  title: post.title,
  subtitle: post.subtitle,
  summary: post.summary,
  body: post.body,
  categoryId: post.categoryId,
  photoId: post.photoId,
  important: post.important,
  pinned: post.pinned,
});

export function NewsEditor({
  post,
  categories,
  onSaved,
  onClose,
}: {
  /** null writes a new story. */
  post: AdminNewsPost | null;
  categories: NewsCategory[];
  onSaved: () => void | Promise<void>;
  onClose: () => void;
}) {
  const save = useServerFn(saveNewsPost);
  const upload = useServerFn(uploadNewsPhoto);
  const [draft, setDraft] = useState<Draft>(() => (post ? toDraft(post) : emptyDraft()));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const status = post?.status ?? "draft";
  const set = (value: Partial<Draft>) => setDraft((current) => ({ ...current, ...value }));
  /** A newly chosen photo; it is uploaded when the story is saved. */
  const [photo, setPhoto] = useState<{ blob: Blob; url: string; uploadedId?: string } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const photoSrc = photo?.url ?? (draft.photoId ? newsPhotoUrl(draft.photoId) : null);
  const busy = saving || preparing;

  useEffect(() => {
    const url = photo?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo?.url]);

  async function choosePhoto(input: HTMLInputElement) {
    const file = input.files?.[0];
    // So that choosing the same file again is noticed.
    input.value = "";
    if (!file) return;
    setPreparing(true);
    setError("");
    try {
      const blob = await shrinkPhoto(file);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setPreparing(false);
    }
  }

  /** The id to save with: the new upload, kept for retries, or the current one. */
  async function photoId() {
    if (!photo) return draft.photoId;
    if (photo.uploadedId) return photo.uploadedId;
    const form = new FormData();
    form.set("photo", photo.blob, "photo");
    const { photoId: uploadedId } = await upload({ data: form });
    setPhoto({ ...photo, uploadedId });
    return uploadedId;
  }

  async function submit(next: NewsStatus) {
    if (!draft.title.trim()) return setError("Completa el título.");
    if (next === "published" && !draft.body.trim())
      return setError("Completa el texto antes de publicar.");
    setSaving(true);
    setError("");
    try {
      await save({ data: { ...draft, photoId: await photoId(), status: next } });
      await onSaved();
      onClose();
    } catch (cause) {
      setError(failure(cause));
      setSaving(false);
    }
  }

  const field = (key: "title" | "subtitle", label: string) => (
    <label className="block space-y-1">
      <span className="font-medium">{label}</span>
      <Input
        value={draft[key]}
        maxLength={NEWS_LIMITS[key]}
        className="min-h-11"
        onChange={(event) => set({ [key]: event.currentTarget.value })}
      />
    </label>
  );

  return (
    <div className="grid gap-6 text-sm @4xl/main:grid-cols-2">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(status);
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">{post ? "Editar noticia" : "Nueva noticia"}</h2>
          <Button type="button" variant="ghost" className="min-h-11" onClick={onClose}>
            Volver sin guardar
          </Button>
        </div>
        {field("title", "Título")}
        {field("subtitle", "Subtítulo (opcional)")}
        <label className="block space-y-1">
          <span className="font-medium">Descripción corta (opcional)</span>
          <Textarea
            value={draft.summary}
            maxLength={NEWS_LIMITS.summary}
            rows={2}
            onChange={(event) => set({ summary: event.currentTarget.value })}
          />
        </label>
        <label className="block space-y-1">
          <span className="font-medium">Texto</span>
          <Textarea
            value={draft.body}
            maxLength={NEWS_LIMITS.body}
            rows={10}
            onChange={(event) => set({ body: event.currentTarget.value })}
          />
        </label>
        <div className="space-y-2">
          <label className="block space-y-1">
            <span className="font-medium">Foto (opcional)</span>
            <Input
              type="file"
              accept="image/*"
              aria-describedby="news-photo-hint"
              disabled={busy}
              className="min-h-11 py-2"
              onChange={(event) => void choosePhoto(event.currentTarget)}
            />
          </label>
          <p id="news-photo-hint" className="text-muted-foreground">
            La foto se muestra completa, sin recortes. Ideal: 1080 × 1080 o 1080 × 1350 píxeles.
          </p>
          {preparing && <p role="status">Preparando la foto…</p>}
          {photoSrc && (
            <Button
              type="button"
              disabled={busy}
              className={otherAction}
              onClick={() => {
                setPhoto(null);
                set({ photoId: null });
              }}
            >
              Quitar foto
            </Button>
          )}
        </div>
        <p className="text-muted-foreground">
          Las noticias son públicas: no incluyas datos personales, fotos de pacientes ni información
          interna.
        </p>
        <label className="block space-y-1">
          <span className="font-medium">Categoría</span>
          <select
            value={draft.categoryId ?? ""}
            className={selectClass}
            onChange={(event) => set({ categoryId: event.currentTarget.value || null })}
          >
            <option value="">Sin categoría</option>
            {categories
              .filter(({ id, archived }) => !archived || id === post?.categoryId)
              .map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            checked={draft.important}
            className="size-5 accent-primary"
            onChange={(event) => set({ important: event.currentTarget.checked })}
          />
          <span>Marcar como importante</span>
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            checked={draft.pinned}
            className="size-5 accent-primary"
            onChange={(event) => set({ pinned: event.currentTarget.checked })}
          />
          <span>
            Fijar como noticia principal
            <span className="block text-muted-foreground">
              Se aplica al publicar y reemplaza a la que esté fijada.
            </span>
          </span>
        </label>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {status === "published" ? (
            <Button type="submit" disabled={busy} className={mainAction}>
              {saving ? "Guardando…" : "Guardar cambios"}
            </Button>
          ) : (
            <>
              <Button
                type="button"
                disabled={busy}
                className={mainAction}
                onClick={() => void submit("published")}
              >
                {saving ? "Guardando…" : "Publicar"}
              </Button>
              <Button type="submit" disabled={busy} className={otherAction}>
                {status === "draft" ? "Guardar borrador" : "Guardar sin publicar"}
              </Button>
            </>
          )}
          {post && status !== "archived" && (
            <Button
              type="button"
              disabled={busy}
              className={otherAction}
              onClick={() => void submit("archived")}
            >
              Archivar
            </Button>
          )}
        </div>
      </form>
      <section aria-labelledby="news-preview-title" className="flex min-w-0 flex-col gap-3">
        <h2 id="news-preview-title" className="text-xl font-semibold">
          Vista previa
        </h2>
        <div className="flex-1 rounded-xl border border-white/70 bg-card/80 p-4 shadow-md backdrop-blur-md md:bg-card/60">
          <NewsArticleView
            photoSrc={photoSrc}
            post={{
              ...draft,
              slug: post?.slug ?? null,
              title: draft.title || "Título de la noticia",
              category: categories.find(({ id }) => id === draft.categoryId) ?? null,
              publishedAt: post?.publishedAt ?? new Date(),
            }}
          />
        </div>
      </section>
    </div>
  );
}

function CategoryRow({
  category,
  onSaved,
}: {
  /** null adds a new one. */
  category: NewsCategory | null;
  onSaved: () => void | Promise<void>;
}) {
  const save = useServerFn(saveNewsCategory);
  // Kept until it is saved, so a retry cannot add the same category twice.
  const newId = useRef<string | null>(null);
  const [name, setName] = useState(category?.name ?? "");
  const [color, setColor] = useState<NewsCategoryColor>(category?.color ?? "teal");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(archived: boolean) {
    if (!name.trim()) return setError("Completa el nombre.");
    setSaving(true);
    setError("");
    try {
      const id = category?.id ?? (newId.current ??= crypto.randomUUID());
      await save({ data: { id, name, color, archived } });
      if (!category) {
        newId.current = null;
        setName("");
      }
      await onSaved();
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="flex flex-wrap items-end gap-2 py-3"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void submit(category?.archived ?? false);
      }}
    >
      <label className="min-w-0 flex-1 basis-40 space-y-1">
        <span className="font-medium">{category ? "Nombre" : "Nueva categoría"}</span>
        <Input
          value={name}
          maxLength={NEWS_LIMITS.category}
          className="min-h-11"
          onChange={(event) => setName(event.currentTarget.value)}
        />
      </label>
      <label className="basis-32 space-y-1">
        <span className="font-medium">Color</span>
        <select
          value={color}
          className={selectClass}
          onChange={(event) => setColor(event.currentTarget.value as NewsCategoryColor)}
        >
          {NEWS_CATEGORY_COLORS.map((value) => (
            <option key={value} value={value}>
              {NEWS_COLOR_LABELS[value]}
            </option>
          ))}
        </select>
      </label>
      <span className="flex min-h-11 items-center gap-2">
        <NewsCategoryBadge name={name || "Categoría"} color={color} />
        {category?.archived && (
          <Badge variant="outline" className="border-border text-foreground">
            Archivada
          </Badge>
        )}
      </span>
      <Button type="submit" disabled={saving} className={otherAction}>
        {category ? "Guardar" : "Agregar"}
      </Button>
      {category && (
        <Button
          type="button"
          variant="ghost"
          disabled={saving}
          className="min-h-11"
          onClick={() => void submit(!category.archived)}
        >
          {category.archived ? "Recuperar" : "Archivar"}
        </Button>
      )}
      {error && (
        <p role="alert" className="basis-full text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

export function NewsAdmin({
  posts,
  categories,
  onSaved,
}: {
  posts: AdminNewsPost[];
  categories: NewsCategory[];
  onSaved: () => void | Promise<void>;
}) {
  const [editing, setEditing] = useState<AdminNewsPost | "new" | null>(null);
  const [filter, setFilter] = useState<NewsStatus | "all">("all");

  if (editing)
    return (
      <NewsEditor
        post={editing === "new" ? null : editing}
        categories={categories}
        onSaved={onSaved}
        onClose={() => setEditing(null)}
      />
    );

  const shown = posts.filter(({ status }) => filter === "all" || status === filter);
  return (
    <div className="space-y-6 text-sm">
      <section aria-labelledby="news-admin-title" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="news-admin-title" className="text-xl font-semibold">
            Noticias
          </h2>
          <Button type="button" className={mainAction} onClick={() => setEditing("new")}>
            Nueva noticia
          </Button>
        </div>
        <label className="flex flex-wrap items-center gap-2">
          <span className="font-medium">Estado</span>
          <select
            value={filter}
            className={`${selectClass} max-w-48`}
            onChange={(event) => setFilter(event.currentTarget.value as NewsStatus | "all")}
          >
            <option value="all">Todas</option>
            <option value="published">Publicadas</option>
            <option value="draft">Borradores</option>
            <option value="archived">Archivadas</option>
          </select>
        </label>
        {shown.length ? (
          <ul className="divide-y rounded-lg border bg-card">
            {shown.map((post) => (
              <li key={post.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3">
                <div className="min-w-0 flex-1 basis-60 space-y-1">
                  <NewsBadges
                    important={post.important}
                    category={categories.find(({ id }) => id === post.categoryId) ?? null}
                  />
                  <p className="break-words text-base font-semibold">{post.title}</p>
                  <p className="text-muted-foreground">
                    {post.publishedAt && `Publicada el ${formatNewsDate(post.publishedAt)} · `}
                    Último cambio de {post.updatedByName}
                  </p>
                </div>
                {post.pinned && <Badge>Principal</Badge>}
                <Badge
                  variant={post.status === "published" ? "secondary" : "outline"}
                  className="border-border text-foreground"
                >
                  {statusLabels[post.status]}
                </Badge>
                <Button
                  type="button"
                  className={otherAction}
                  aria-label={`Editar ${post.title}`}
                  onClick={() => setEditing(post)}
                >
                  Editar
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">
            {posts.length
              ? "No hay noticias en ese estado."
              : "Todavía no hay noticias. Crea la primera."}
          </p>
        )}
      </section>
      <details className="rounded-lg border bg-card px-3">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">Categorías</summary>
        <div className="divide-y">
          {categories.map((category) => (
            <CategoryRow
              key={`${category.id}-${category.archived}`}
              category={category}
              onSaved={onSaved}
            />
          ))}
          <CategoryRow category={null} onSaved={onSaved} />
        </div>
      </details>
    </div>
  );
}
