import { describe, expect, it, vi } from "vitest";
import { newsStoryMeta, shareStory } from "./news-share";

const story = { title: "Curso de RCP", url: "https://example.test/noticias/a" };

describe("sharing a story", () => {
  it("opens the share menu when the device has one", async () => {
    const share = vi.fn(async () => {});
    const writeText = vi.fn(async () => {});
    expect(await shareStory(story, { share, clipboard: { writeText } })).toBe("shared");
    expect(share).toHaveBeenCalledWith(story);
    expect(writeText).not.toHaveBeenCalled();
  });

  it("does nothing else when the person closes the share menu", async () => {
    const writeText = vi.fn(async () => {});
    const share = async () => {
      throw Object.assign(new Error("closed"), { name: "AbortError" });
    };
    expect(await shareStory(story, { share, clipboard: { writeText } })).toBe("cancelled");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("copies the link without a share menu or when it fails", async () => {
    const writeText = vi.fn(async () => {});
    expect(await shareStory(story, { clipboard: { writeText } })).toBe("copied");
    const share = async () => {
      throw new Error("not allowed");
    };
    expect(await shareStory(story, { share, clipboard: { writeText } })).toBe("copied");
    expect(writeText).toHaveBeenLastCalledWith(story.url);
  });

  it("says so when the link cannot be copied", async () => {
    expect(await shareStory(story, {})).toBe("failed");
  });
});

describe("link preview of a story", () => {
  const post = {
    id: "a",
    slug: "brindis",
    title: "Brindis",
    subtitle: "Todos invitados",
    summary: "Están todos invitados.",
    body: "Texto largo",
    photoId: "photo-a",
  };
  const value = (meta: ReturnType<typeof newsStoryMeta>, key: string) =>
    meta.find((entry) => "property" in entry && entry.property === key)?.content;

  it("shows the story title, summary, address and photo", () => {
    const meta = newsStoryMeta(post, "https://example.test");
    expect(meta).toContainEqual({ title: "Brindis · SeLIAR Enfermería" });
    expect(value(meta, "og:title")).toBe("Brindis");
    expect(value(meta, "og:description")).toBe("Están todos invitados.");
    expect(value(meta, "og:type")).toBe("article");
    expect(value(meta, "og:url")).toBe("https://example.test/noticias/brindis");
    expect(value(meta, "og:image")).toBe("https://example.test/noticias/fotos/photo-a");
  });

  it("falls back to the subtitle or the start of the text, and has no image without a photo", () => {
    const meta = newsStoryMeta({ ...post, summary: "", photoId: null }, "https://example.test");
    expect(value(meta, "og:description")).toBe("Todos invitados");
    expect(value(meta, "og:image")).toBeUndefined();
    const long = newsStoryMeta(
      { ...post, summary: "", subtitle: "", body: `Uno\n\n${"dos ".repeat(80)}` },
      "https://example.test",
    );
    expect(value(long, "og:description")).toMatch(/^Uno dos dos .*…$/);
    expect(value(long, "og:description")!.length).toBeLessThanOrEqual(160);
  });

  it("keeps a plain title when the story does not exist", () => {
    expect(newsStoryMeta(undefined, "https://example.test")).toEqual([
      { title: "Noticia · SeLIAR Enfermería" },
    ]);
  });
});
