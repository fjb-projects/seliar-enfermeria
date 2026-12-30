import { describe, expect, it } from "vitest";
import { newsSlug } from "./news";

describe("link of a story", () => {
  it("is the title without accents, signs or capitals", () => {
    expect(newsSlug("  ¡Brindis de Fin de Año! (2026) ")).toBe("brindis-de-fin-de-ano-2026");
    expect(newsSlug("Guía: atención pediátrica")).toBe("guia-atencion-pediatrica");
  });

  it("stays short without cutting a word", () => {
    const slug = newsSlug("palabra ".repeat(30));
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug).toMatch(/^palabra(-palabra)*$/);
  });

  it("still gives an address when the title has no letters or numbers", () => {
    expect(newsSlug("¡¿...?!")).toBe("noticia");
  });
});
