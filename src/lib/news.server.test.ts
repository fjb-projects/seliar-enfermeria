import { beforeEach, describe, expect, it } from "vitest";
import {
  NEWS_PAGE_SIZE,
  newsSchemas,
  type AdminNewsPost,
  type NewsArticle,
  type NewsCategory,
  type SaveNewsPost,
} from "./news";
import { createNewsService, type NewsStore } from "./news.server";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const NOTICE = uuid(901);
const OLD = uuid(902);

let posts: Map<string, AdminNewsPost>;
let categories: NewsCategory[];
let clock: Date;

const store: NewsStore = {
  transaction: (work) => {
    const published = () =>
      [...posts.values()]
        .filter((p) => p.status === "published")
        .sort((a, b) => b.publishedAt!.getTime() - a.publishedAt!.getTime())
        .map((p): NewsArticle => ({
          id: p.id,
          slug: p.slug,
          title: p.title,
          subtitle: p.subtitle,
          summary: p.summary,
          body: p.body,
          important: p.important,
          photoId: p.photoId,
          category: categories.find((c) => c.id === p.categoryId) ?? null,
          publishedAt: p.publishedAt!,
        }));
    return work({
      findAdministrator: async (id) => (id === "admin" ? { name: "Ana" } : null),
      listPublished: async ({ limit, offset }) => published().slice(offset, offset + limit),
      findPinned: async () => published().find((p) => posts.get(p.id)!.pinned) ?? null,
      findPublished: async (key) =>
        published().find((p) => ("id" in key ? p.id === key.id : p.slug === key.slug)) ?? null,
      findSlugs: async (base) =>
        [...posts.values()].flatMap(({ slug }) =>
          slug && (slug === base || slug.startsWith(`${base}-`)) ? [slug] : [],
        ),
      listPosts: async () => [...posts.values()],
      findPost: async (id) => posts.get(id) ?? null,
      listCategories: async () => categories,
      findPhotoStatuses: async (photoId) =>
        [...posts.values()].filter((p) => p.photoId === photoId).map((p) => p.status),
      unpinOthers: async (id) => {
        for (const post of posts.values()) if (post.id !== id) post.pinned = false;
      },
      insertPost: async (id, post, by) => {
        posts.set(id, { id, version: 1, ...post, updatedAt: clock, updatedByName: by.name });
        return true;
      },
      updatePost: async (id, version, post, by) => {
        if (posts.get(id)?.version !== version) return false;
        posts.set(id, {
          id,
          version: version + 1,
          ...post,
          updatedAt: clock,
          updatedByName: by.name,
        });
        return true;
      },
      upsertCategory: async (category) => {
        categories = [...categories.filter((c) => c.id !== category.id), category];
      },
    });
  },
};
const service = createNewsService(store, () => clock);

const story = (n: number, value: Partial<SaveNewsPost> = {}): SaveNewsPost => ({
  id: uuid(n),
  version: 0,
  title: `Noticia ${n}`,
  subtitle: "",
  summary: "",
  body: "Texto",
  categoryId: null,
  important: false,
  pinned: false,
  photoId: null,
  status: "published",
  ...value,
});
/** Saves on the given day of December, so the order is known. */
async function publish(n: number, value: Partial<SaveNewsPost> = {}) {
  clock = new Date(Date.UTC(2026, 11, n, 12));
  await service.savePost("admin", story(n, value));
}

beforeEach(() => {
  posts = new Map();
  categories = [
    { id: NOTICE, name: "Aviso", color: "orange", archived: false },
    { id: OLD, name: "Vieja", color: "gray", archived: true },
  ];
  clock = new Date("2026-12-01T12:00:00Z");
});

describe("news photos", () => {
  const PHOTO = uuid(800);

  it("carries the photo to readers and lets it be removed", async () => {
    await publish(1, { photoId: PHOTO });
    expect((await service.front())?.lead.photoId).toBe(PHOTO);
    await service.savePost("admin", story(1, { version: 1, photoId: null }));
    expect((await service.front())?.lead.photoId).toBeNull();
  });

  it("is public only while a published story uses it", async () => {
    expect(await service.photoVisibility(PHOTO)).toBeNull();
    await publish(1, { photoId: PHOTO, status: "draft" });
    expect(await service.photoVisibility(PHOTO)).toBe("private");
    await service.savePost("admin", story(1, { version: 1, photoId: PHOTO }));
    expect(await service.photoVisibility(PHOTO)).toBe("public");
    await service.savePost("admin", story(1, { version: 2, photoId: PHOTO, status: "archived" }));
    expect(await service.photoVisibility(PHOTO)).toBe("private");
  });
});

describe("news for readers", () => {
  it("shows nothing until a story is published", async () => {
    await publish(1, { status: "draft" });
    await publish(2, { status: "archived" });
    expect(await service.front()).toBeNull();
    expect(await service.page({ page: 1 })).toEqual({ posts: [], hasMore: false });
    expect(await service.article({ ref: uuid(1) })).toBeNull();
    expect(await service.article({ ref: uuid(2) })).toBeNull();
  });

  it("leads with the newest and keeps the rest newest first", async () => {
    for (const n of [1, 2, 3]) await publish(n);
    const front = await service.front();
    expect(front?.lead.id).toBe(uuid(3));
    expect(front?.rest.map((p) => p.id)).toEqual([uuid(2), uuid(1)]);
  });

  it("leads with the fixed story without repeating it", async () => {
    await publish(1, { pinned: true });
    for (const n of [2, 3]) await publish(n);
    const front = await service.front();
    expect(front?.lead.id).toBe(uuid(1));
    expect(front?.rest.map((p) => p.id)).toEqual([uuid(3), uuid(2)]);
  });

  it("carries both badges", async () => {
    await publish(1, { important: true, categoryId: NOTICE });
    expect((await service.front())?.lead).toMatchObject({
      important: true,
      category: { name: "Aviso", color: "orange" },
    });
  });

  it("splits all the news in pages", async () => {
    for (let n = 1; n <= NEWS_PAGE_SIZE + 1; n += 1) await publish(n);
    const first = await service.page({ page: 1 });
    expect(first.posts).toHaveLength(NEWS_PAGE_SIZE);
    expect(first.hasMore).toBe(true);
    const second = await service.page({ page: 2 });
    expect(second.posts.map((p) => p.id)).toEqual([uuid(1)]);
    expect(second.hasMore).toBe(false);
  });
});

describe("news administration", () => {
  it("is only for administrators", async () => {
    const denied = "Se requiere administración vigente.";
    await expect(service.admin("efa")).rejects.toThrow(denied);
    await expect(service.savePost("efa", story(1))).rejects.toThrow(denied);
    await expect(
      service.saveCategory("efa", { id: uuid(5), name: "X", color: "teal", archived: false }),
    ).rejects.toThrow(denied);
    expect(posts.size).toBe(0);
  });

  it("dates a story when it is first published and keeps that date", async () => {
    await publish(1, { status: "draft" });
    expect(posts.get(uuid(1))?.publishedAt).toBeNull();
    clock = new Date("2026-12-10T12:00:00Z");
    await service.savePost("admin", story(1, { version: 1 }));
    clock = new Date("2026-12-20T12:00:00Z");
    await service.savePost("admin", story(1, { version: 2, title: "Corregida" }));
    expect(posts.get(uuid(1))).toMatchObject({
      title: "Corregida",
      publishedAt: new Date("2026-12-10T12:00:00Z"),
    });
  });

  it("keeps a single main story, and never a draft", async () => {
    await publish(1, { pinned: true });
    await publish(2, { pinned: true, status: "draft" });
    expect(posts.get(uuid(1))?.pinned).toBe(true);
    expect(posts.get(uuid(2))?.pinned).toBe(false);
    await publish(3, { pinned: true });
    expect(posts.get(uuid(1))?.pinned).toBe(false);
    expect(posts.get(uuid(3))?.pinned).toBe(true);
  });

  it("does not overwrite a newer edit", async () => {
    await publish(1);
    await service.savePost("admin", story(1, { version: 1, title: "Segunda" }));
    await expect(
      service.savePost("admin", story(1, { version: 1, title: "Tardía" })),
    ).rejects.toThrow("cambió mientras la editabas");
    expect(posts.get(uuid(1))?.title).toBe("Segunda");
  });

  it("accepts a retry of the same creation, but not another story with its id", async () => {
    await publish(1);
    await service.savePost("admin", story(1));
    expect(posts.get(uuid(1))?.version).toBe(1);
    await expect(service.savePost("admin", story(1, { title: "Otra" }))).rejects.toThrow(
      "ya existe",
    );
  });

  it("does not offer an archived category, but a story that had it can still be edited", async () => {
    await expect(publish(1, { categoryId: OLD })).rejects.toThrow("no está disponible");
    await publish(2, { categoryId: NOTICE });
    await service.saveCategory("admin", {
      id: NOTICE,
      name: "Aviso",
      color: "orange",
      archived: true,
    });
    await service.savePost("admin", story(2, { version: 1, categoryId: NOTICE, title: "Nueva" }));
    expect(posts.get(uuid(2))?.title).toBe("Nueva");
  });

  it("edits a category and refuses a repeated name", async () => {
    await publish(1, { categoryId: NOTICE });
    await service.saveCategory("admin", {
      id: NOTICE,
      name: "Avisos",
      color: "blue",
      archived: false,
    });
    expect((await service.front())?.lead.category).toMatchObject({ name: "Avisos", color: "blue" });
    await expect(
      service.saveCategory("admin", {
        id: uuid(5),
        name: "AVISOS",
        color: "teal",
        archived: false,
      }),
    ).rejects.toThrow("Ya existe una categoría");
  });

  it("refuses an empty title and an unknown color", () => {
    expect(newsSchemas.savePost.safeParse(story(1, { title: "  " })).success).toBe(false);
    expect(
      newsSchemas.saveCategory.safeParse({
        id: uuid(5),
        name: "X",
        color: "red",
        archived: false,
      }).success,
    ).toBe(false);
  });
});

describe("story links", () => {
  const slugs = () => [...posts.values()].map((p) => p.slug);

  it("takes the link from the title when the story is first published, and keeps it", async () => {
    await publish(1, { title: "Brindis de fin de año", status: "draft" });
    expect(slugs()).toEqual([null]);
    await service.savePost("admin", story(1, { version: 1, title: "Brindis fin de año" }));
    await service.savePost("admin", story(1, { version: 2, title: "Brindis corregido" }));
    expect(slugs()).toEqual(["brindis-fin-de-ano"]);
  });

  it("numbers repeated titles", async () => {
    for (const n of [1, 2, 3]) await publish(n, { title: "Aviso" });
    expect(slugs()).toEqual(["aviso", "aviso-2", "aviso-3"]);
  });

  it("does not take the address the photos use", async () => {
    await publish(1, { title: "Fotos" });
    expect(slugs()).toEqual(["fotos-2"]);
  });

  it("opens a published story by its link or by its old long address", async () => {
    await publish(1, { title: "Curso de RCP" });
    await publish(2, { title: "Borrador", status: "draft" });
    expect((await service.article({ ref: "curso-de-rcp" }))?.id).toBe(uuid(1));
    expect((await service.article({ ref: uuid(1) }))?.id).toBe(uuid(1));
    expect(await service.article({ ref: "borrador" })).toBeNull();
    expect(newsSchemas.article.safeParse({ ref: "../admin" }).success).toBe(false);
  });
});
