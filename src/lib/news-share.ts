import { newsPhotoUrl, newsRef } from "./news";

const DESCRIPTION_MAX = 160;

type Story = {
  id: string;
  slug: string | null;
  title: string;
  subtitle: string;
  summary: string;
  body: string;
  photoId: string | null;
};

function description({ summary, subtitle, body }: Story) {
  const text = (summary || subtitle || body).replace(/\s+/g, " ").trim();
  return text.length > DESCRIPTION_MAX ? `${text.slice(0, DESCRIPTION_MAX - 1).trimEnd()}…` : text;
}

/** What chats and social networks read to draw the preview of a story link. */
export function newsStoryMeta(story: Story | undefined, origin: string) {
  if (!story) return [{ title: "Noticia · SeLIAR Enfermería" }];
  const text = description(story);
  return [
    { title: `${story.title} · SeLIAR Enfermería` },
    { name: "description", content: text },
    { property: "og:title", content: story.title },
    { property: "og:description", content: text },
    { property: "og:type", content: "article" },
    { property: "og:url", content: `${origin}/noticias/${newsRef(story)}` },
    ...(story.photoId
      ? [{ property: "og:image", content: origin + newsPhotoUrl(story.photoId) }]
      : []),
  ];
}

type ShareDevice = {
  share?: (data: { title: string; url: string }) => Promise<void>;
  clipboard?: { writeText(text: string): Promise<void> };
};

/** Opens the device's share menu, and copies the link where there is none. */
export async function shareStory(story: { title: string; url: string }, device: ShareDevice) {
  if (device.share) {
    try {
      await device.share(story);
      return "shared";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "cancelled";
    }
  }
  try {
    await device.clipboard!.writeText(story.url);
    return "copied";
  } catch {
    return "failed";
  }
}
