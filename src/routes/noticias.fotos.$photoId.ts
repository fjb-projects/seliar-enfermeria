import { createFileRoute } from "@tanstack/react-router";

/** News photos come from the private bucket through here. */
export const Route = createFileRoute("/noticias/fotos/$photoId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const [{ serveNewsPhoto, createPhotoStorage }, { news }, { currentAccessSession }, access] =
          await Promise.all([
            import("@/lib/news-photo.server"),
            import("@/lib/news.server.db"),
            import("@/lib/auth.functions"),
            import("@/lib/access"),
          ]);
        return serveNewsPhoto(params.photoId, {
          storage: createPhotoStorage(process.env),
          visibility: (id) => news.photoVisibility(id),
          isAdministrator: async () => {
            try {
              access.requireAdministrator(await currentAccessSession());
              return true;
            } catch {
              return false;
            }
          },
        });
      },
    },
  },
});
