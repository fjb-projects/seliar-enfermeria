import { z } from "zod";

export const NEWS_CATEGORY_COLORS = ["teal", "orange", "blue", "green", "violet", "gray"] as const;
export type NewsCategoryColor = (typeof NEWS_CATEGORY_COLORS)[number];
export const NEWS_COLOR_LABELS: Record<NewsCategoryColor, string> = {
  teal: "Petróleo",
  orange: "Naranja",
  blue: "Azul",
  green: "Verde",
  violet: "Violeta",
  gray: "Gris",
};
export const NEWS_STATUSES = ["draft", "published", "archived"] as const;
export type NewsStatus = (typeof NEWS_STATUSES)[number];

/** Same limits as the checks of the news tables. */
export const NEWS_LIMITS = { title: 140, subtitle: 200, summary: 300, body: 20_000, category: 30 };
export const NEWS_PAGE_SIZE = 12;
/** What the server accepts; the browser shrinks photos well below it. */
export const NEWS_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const newsPhotoUrl = (photoId: string) => `/noticias/fotos/${photoId}`;

export type NewsBadge = { name: string; color: NewsCategoryColor };
const SLUG_MAX = 80;
/** The readable end of a story's address, made of whole words of its title. */
export function newsSlug(title: string) {
  const words =
    title
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .match(/[a-z0-9]+/g) ?? [];
  let slug = "";
  for (const word of words) {
    const next = slug ? `${slug}-${word}` : word;
    if (next.length > SLUG_MAX) break;
    slug = next;
  }
  return slug || words[0]?.slice(0, SLUG_MAX) || "noticia";
}
/** How a story is addressed; one that has no link yet goes by its id. */
export const newsRef = (post: { id: string; slug: string | null }) => post.slug ?? post.id;

/** What readers get: no author and no internal state. */
export type NewsSummary = {
  id: string;
  slug: string | null;
  title: string;
  subtitle: string;
  summary: string;
  important: boolean;
  category: NewsBadge | null;
  photoId: string | null;
  publishedAt: Date;
};
export type NewsArticle = NewsSummary & { body: string };
export type NewsFront = { lead: NewsSummary; rest: NewsSummary[] } | null;
export type NewsPage = { posts: NewsSummary[]; hasMore: boolean };

export type NewsCategory = NewsBadge & { id: string; archived: boolean };
export type AdminNewsPost = {
  id: string;
  slug: string | null;
  version: number;
  title: string;
  subtitle: string;
  summary: string;
  body: string;
  categoryId: string | null;
  photoId: string | null;
  important: boolean;
  pinned: boolean;
  status: NewsStatus;
  publishedAt: Date | null;
  updatedAt: Date;
  updatedByName: string;
};

const id = z.string().uuid();
const text = (max: number) => z.string().trim().max(max);
export const newsSchemas = {
  page: z.object({ page: z.number().int().min(1).max(1000) }).strict(),
  /** A story's link, or its id. */
  article: z
    .object({
      ref: z
        .string()
        .max(100)
        .regex(/^[a-z0-9-]+$/i),
    })
    .strict(),
  savePost: z
    .object({
      id,
      /** Version being edited; 0 creates the story. */
      version: z.number().int().min(0),
      title: text(NEWS_LIMITS.title).min(1, "Completa el título."),
      subtitle: text(NEWS_LIMITS.subtitle),
      summary: text(NEWS_LIMITS.summary),
      body: text(NEWS_LIMITS.body),
      categoryId: id.nullable(),
      photoId: id.nullable(),
      important: z.boolean(),
      pinned: z.boolean(),
      status: z.enum(NEWS_STATUSES),
    })
    .strict(),
  saveCategory: z
    .object({
      id,
      name: text(NEWS_LIMITS.category).min(1, "Completa el nombre."),
      color: z.enum(NEWS_CATEGORY_COLORS),
      archived: z.boolean(),
    })
    .strict(),
};
export type SaveNewsPost = z.infer<typeof newsSchemas.savePost>;
export type SaveNewsCategory = z.infer<typeof newsSchemas.saveCategory>;

const newsDate = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Argentina/Cordoba",
});
export const formatNewsDate = (date: Date) => newsDate.format(date);
