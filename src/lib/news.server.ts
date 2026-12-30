import { z } from "zod";
import {
  NEWS_PAGE_SIZE,
  newsSlug,
  type AdminNewsPost,
  type NewsArticle,
  type NewsCategory,
  type NewsFront,
  type NewsPage,
  type NewsStatus,
  type NewsSummary,
  type SaveNewsCategory,
  type SaveNewsPost,
} from "./news";

const FRONT_SIZE = 6;
/** Paths already used under /noticias. */
const RESERVED_SLUGS = ["fotos"];

type PostContent = Omit<SaveNewsPost, "id" | "version">;
type StoredContent = PostContent & { publishedAt: Date | null; slug: string | null };
type Actor = { userId: string; name: string };

export type NewsTransaction = {
  /** Name of an active administrator, or null for anyone else. */
  findAdministrator(userId: string): Promise<{ name: string } | null>;
  /** Published stories, newest first. */
  listPublished(range: { limit: number; offset: number }): Promise<NewsSummary[]>;
  findPinned(): Promise<NewsSummary | null>;
  findPublished(key: { id: string } | { slug: string }): Promise<NewsArticle | null>;
  /** Links already taken that are `base` or start with it; held until the transaction ends. */
  findSlugs(base: string): Promise<string[]>;
  listPosts(): Promise<AdminNewsPost[]>;
  findPost(id: string): Promise<AdminNewsPost | null>;
  listCategories(): Promise<NewsCategory[]>;
  /** Status of every story that uses the photo. */
  findPhotoStatuses(photoId: string): Promise<NewsStatus[]>;
  unpinOthers(id: string): Promise<void>;
  /** False when the id already exists. */
  insertPost(id: string, post: StoredContent, by: Actor): Promise<boolean>;
  /** False when that version is no longer the current one. */
  updatePost(id: string, version: number, post: StoredContent, by: Actor): Promise<boolean>;
  upsertCategory(category: SaveNewsCategory): Promise<void>;
};
export type NewsStore = {
  transaction<T>(work: (tx: NewsTransaction) => Promise<T>): Promise<T>;
};

const contentKeys = [
  "title",
  "subtitle",
  "summary",
  "body",
  "categoryId",
  "photoId",
  "important",
  "pinned",
  "status",
] as const;

async function freeSlug(tx: NewsTransaction, title: string) {
  const base = newsSlug(title);
  const taken = new Set([...RESERVED_SLUGS, ...(await tx.findSlugs(base))]);
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

export function createNewsService(store: NewsStore, now: () => Date = () => new Date()) {
  function asAdministrator<T>(
    userId: string,
    work: (tx: NewsTransaction, actor: Actor) => Promise<T>,
  ) {
    return store.transaction(async (tx) => {
      const administrator = await tx.findAdministrator(userId);
      if (!administrator) throw new Error("Se requiere administración vigente.");
      return work(tx, { userId, name: administrator.name });
    });
  }

  return {
    /** Main story (the fixed one, or the newest) and the next ones, for the home. */
    front(): Promise<NewsFront> {
      return store.transaction(async (tx) => {
        const newest = await tx.listPublished({ limit: FRONT_SIZE, offset: 0 });
        const lead = (await tx.findPinned()) ?? newest[0];
        if (!lead) return null;
        return {
          lead,
          rest: newest.filter(({ id }) => id !== lead.id).slice(0, FRONT_SIZE - 1),
        };
      });
    },

    page({ page }: { page: number }): Promise<NewsPage> {
      return store.transaction(async (tx) => {
        const posts = await tx.listPublished({
          limit: NEWS_PAGE_SIZE + 1,
          offset: (page - 1) * NEWS_PAGE_SIZE,
        });
        return { posts: posts.slice(0, NEWS_PAGE_SIZE), hasMore: posts.length > NEWS_PAGE_SIZE };
      });
    },

    article({ ref }: { ref: string }): Promise<NewsArticle | null> {
      const key = z.string().uuid().safeParse(ref).success
        ? { id: ref }
        : { slug: ref.toLowerCase() };
      return store.transaction((tx) => tx.findPublished(key));
    },

    /** Public while a published story uses the photo; null when no story does. */
    photoVisibility(photoId: string): Promise<"public" | "private" | null> {
      return store.transaction(async (tx) => {
        const statuses = await tx.findPhotoStatuses(photoId);
        if (!statuses.length) return null;
        return statuses.includes("published") ? "public" : "private";
      });
    },

    admin(userId: string): Promise<{ posts: AdminNewsPost[]; categories: NewsCategory[] }> {
      return asAdministrator(userId, async (tx) => ({
        posts: await tx.listPosts(),
        categories: await tx.listCategories(),
      }));
    },

    savePost(userId: string, { id, version, ...input }: SaveNewsPost): Promise<void> {
      return asAdministrator(userId, async (tx, actor) => {
        // Only a published story can be the main one, so a draft never takes the current one down.
        const content = { ...input, pinned: input.pinned && input.status === "published" };
        const current = await tx.findPost(id);
        if (content.categoryId !== null && content.categoryId !== current?.categoryId) {
          const category = (await tx.listCategories()).find((c) => c.id === content.categoryId);
          if (!category || category.archived) throw new Error("Esa categoría no está disponible.");
        }
        if (version === 0 && current) {
          // A retry of the same creation is fine; anything else would hide a change.
          if (contentKeys.every((key) => current[key] === content[key])) return;
          throw new Error("La noticia ya existe. Vuelve a abrirla para editarla.");
        }
        const publishing = content.status === "published";
        const post = {
          ...content,
          publishedAt: current?.publishedAt ?? (publishing ? now() : null),
          // Set once, so links already sent keep working after the title is corrected.
          slug: current?.slug ?? (publishing ? await freeSlug(tx, content.title) : null),
        };
        if (content.pinned) await tx.unpinOthers(id);
        const saved =
          version === 0
            ? await tx.insertPost(id, post, actor)
            : await tx.updatePost(id, version, post, actor);
        if (!saved)
          throw new Error("La noticia cambió mientras la editabas. Vuelve a abrirla y reintenta.");
      });
    },

    saveCategory(userId: string, input: SaveNewsCategory): Promise<void> {
      return asAdministrator(userId, async (tx) => {
        const key = input.name.toLocaleLowerCase("es");
        const repeated = (await tx.listCategories()).some(
          (c) => c.id !== input.id && c.name.toLocaleLowerCase("es") === key,
        );
        if (repeated) throw new Error("Ya existe una categoría con ese nombre.");
        await tx.upsertCategory(input);
      });
    },
  };
}
