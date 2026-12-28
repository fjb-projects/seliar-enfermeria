import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { requireAdministrator } from "./access";
import { currentAccessSession } from "./auth.functions";
import { newsSchemas } from "./news";

const getService = createServerOnlyFn(async () => (await import("./news.server.db")).news);

const storePhoto = createServerOnlyFn(async (value: unknown) => {
  const { createPhotoStorage, readNewsPhoto } = await import("./news-photo.server");
  const storage = createPhotoStorage(process.env);
  if (!storage) throw new Error("La carga de fotos no está configurada.");
  const photo = await readNewsPhoto(value);
  const photoId = crypto.randomUUID();
  await storage.put(photoId, photo);
  return { photoId };
});

async function adminId() {
  return requireAdministrator(await currentAccessSession()).userId;
}

// Public: the home and the news pages are open, with or without a session.
export const getNewsFront = createServerFn({ method: "GET" }).handler(async () =>
  (await getService()).front(),
);

export const getNewsPage = createServerFn({ method: "GET" })
  .validator((data: unknown) => newsSchemas.page.parse(data))
  .handler(async ({ data }) => (await getService()).page(data));

export const getNewsArticle = createServerFn({ method: "GET" })
  .validator((data: unknown) => newsSchemas.article.parse(data))
  .handler(async ({ data }) => (await getService()).article(data));

export const getNewsAdmin = createServerFn({ method: "GET" }).handler(async () =>
  (await getService()).admin(await adminId()),
);

/** Stores a photo and returns its id, which saving the story then links to it. */
export const uploadNewsPhoto = createServerFn({ method: "POST" })
  .validator((data: unknown) => {
    if (!(data instanceof FormData)) throw new Error("Elige una foto.");
    return data;
  })
  .handler(async ({ data }) => {
    await adminId();
    return storePhoto(data.get("photo"));
  });

export const saveNewsPost = createServerFn({ method: "POST" })
  .validator((data: unknown) => newsSchemas.savePost.parse(data))
  .handler(async ({ data }) => (await getService()).savePost(await adminId(), data));

export const saveNewsCategory = createServerFn({ method: "POST" })
  .validator((data: unknown) => newsSchemas.saveCategory.parse(data))
  .handler(async ({ data }) => (await getService()).saveCategory(await adminId(), data));
