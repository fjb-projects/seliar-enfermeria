import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AdminNewsPost, NewsSummary } from "@/lib/news";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    children,
    ...props
  }: {
    to: string;
    params?: { newsId: string };
    children: ReactNode;
  }) => (
    <a href={params ? to.replace("$newsId", params.newsId) : to} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/news.functions", () => ({
  saveNewsPost: vi.fn(),
  saveNewsCategory: vi.fn(),
  uploadNewsPhoto: vi.fn(),
}));

import { HomeNews, NewsArticleView, NewsBadges, NewsBody } from "./News";
import { NewsAdmin, NewsEditor } from "./NewsAdmin";

const post = (id: string, value: Partial<NewsSummary> = {}): NewsSummary => ({
  id,
  slug: null,
  title: `Título ${id}`,
  subtitle: "",
  summary: "",
  important: false,
  category: null,
  photoId: null,
  publishedAt: new Date("2026-12-24T02:00:00Z"),
  ...value,
});
const render = renderToStaticMarkup;

describe("news on the home", () => {
  it("hides the section without news and keeps the rest of the home", () => {
    const html = render(<HomeNews front={null}>Gestiones</HomeNews>);
    expect(html).toContain("Gestiones");
    expect(html).not.toContain("Noticias");
  });

  it("shows the main story, the next ones and then the rest of the home", () => {
    const html = render(
      <HomeNews front={{ lead: post("a"), rest: [post("b"), post("c")] }}>Gestiones</HomeNews>,
    );
    const order = ["/noticias/a", "/noticias/b", "/noticias/c", "Gestiones"].map((text) =>
      html.indexOf(text),
    );
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect(order[0]).toBeGreaterThan(-1);
    expect(html).toContain("Ver todas");
    // Argentina is still on the 23rd at that time.
    expect(html).toContain("23 de diciembre de 2026");
  });

  it("puts Importante before the category, both above the title", () => {
    const html = render(
      <HomeNews
        front={{
          lead: post("a", { important: true, category: { name: "Aviso", color: "orange" } }),
          rest: [],
        }}
      >
        Gestiones
      </HomeNews>,
    );
    expect(html.indexOf("Importante")).toBeGreaterThan(-1);
    expect(html.indexOf("Importante")).toBeLessThan(html.indexOf("Aviso"));
    expect(html.indexOf("Aviso")).toBeLessThan(html.indexOf("Título a"));
    expect(render(<NewsBadges important={false} category={null} />)).toBe("");
  });
});

describe("news text", () => {
  it("splits paragraphs, links only web addresses and escapes markup", () => {
    const html = render(
      <NewsBody
        text={"Hola <b>equipo</b>\n\nVer https://example.test/a. También javascript:alert(1)"}
      />,
    );
    expect(html.match(/<p /g)).toHaveLength(2);
    expect(html).toContain('href="https://example.test/a"');
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain("&lt;b&gt;");
  });
});

describe("news administration", () => {
  const categories = [
    { id: "c1", name: "Aviso", color: "orange" as const, archived: false },
    { id: "c2", name: "Vieja", color: "gray" as const, archived: true },
  ];
  const saved: AdminNewsPost = {
    id: "p1",
    slug: "curso-de-rcp",
    version: 3,
    title: "Curso de RCP",
    subtitle: "",
    summary: "",
    body: "Texto",
    categoryId: "c1",
    photoId: null,
    important: true,
    pinned: true,
    status: "published",
    publishedAt: new Date("2026-12-24T12:00:00Z"),
    updatedAt: new Date("2026-12-24T12:00:00Z"),
    updatedByName: "Ana",
  };

  it("lists each story with its state and lets categories be edited", () => {
    const html = render(<NewsAdmin posts={[saved]} categories={categories} onSaved={vi.fn()} />);
    for (const text of ["Nueva noticia", "Curso de RCP", "Publicada", "Principal", "Importante"])
      expect(html).toContain(text);
    expect(html).toContain("Nueva categoría");
    expect(html).toContain("Recuperar");
  });

  it("offers to publish a new story and only the active categories", () => {
    const html = render(
      <NewsEditor post={null} categories={categories} onSaved={vi.fn()} onClose={vi.fn()} />,
    );
    expect(html).toContain("Publicar</button>");
    expect(html).toContain("Guardar borrador");
    expect(html).not.toContain("Archivar</button>");
    expect(html).toContain('<option value="c1">Aviso</option>');
    expect(html).not.toContain("Vieja");
    expect(html).toContain("Las noticias son públicas");
  });

  it("saves changes or archives a published story", () => {
    const html = render(
      <NewsEditor post={saved} categories={categories} onSaved={vi.fn()} onClose={vi.fn()} />,
    );
    expect(html).toContain("Guardar cambios");
    expect(html).toContain("Archivar</button>");
    expect(html).not.toContain("Publicar</button>");
  });
});

describe("news photos", () => {
  const src = (id: string) => `src="/noticias/fotos/${id}"`;

  it("shows the photo on the main story, the list and the story page", () => {
    const front = {
      lead: post("a", { photoId: "photo-a" }),
      rest: [post("b", { photoId: "photo-b" }), post("c")],
    };
    const home = render(<HomeNews front={front}>Gestiones</HomeNews>);
    expect(home).toContain(src("photo-a"));
    expect(home).toContain(src("photo-b"));
    expect(home.match(/<img/g)).toHaveLength(2);
    const story = render(<NewsArticleView post={{ ...front.lead, body: "Texto" }} />);
    expect(story).toContain(src("photo-a"));
    expect(render(<NewsArticleView post={{ ...post("c"), body: "Texto" }} />)).not.toContain(
      "<img",
    );
  });

  it("lets a photo be chosen, and removed only when there is one", () => {
    const editor = (photoId: string | null) =>
      render(
        <NewsEditor
          post={{
            id: "p1",
            slug: null,
            version: 1,
            title: "Curso",
            subtitle: "",
            summary: "",
            body: "Texto",
            categoryId: null,
            photoId,
            important: false,
            pinned: false,
            status: "draft",
            publishedAt: null,
            updatedAt: new Date(),
            updatedByName: "Ana",
          }}
          categories={[]}
          onSaved={vi.fn()}
          onClose={vi.fn()}
        />,
      );
    expect(editor(null)).toContain('type="file"');
    expect(editor(null)).not.toContain("Quitar foto");
    expect(editor("photo-a")).toContain("Quitar foto");
    expect(editor("photo-a")).toContain(src("photo-a"));
  });
});

describe("news photo shapes and sharing", () => {
  const front = {
    lead: post("a", { photoId: "photo-a" }),
    rest: [post("b", { photoId: "photo-b" })],
  };

  it("never crops a photo on the home", () => {
    const images = render(<HomeNews front={front}>Gestiones</HomeNews>).match(/<img[^>]*>/g)!;
    expect(images).toHaveLength(2);
    for (const image of images) {
      expect(image).toContain("object-contain");
      expect(image).not.toContain("object-cover");
    }
  });

  it("offers to share the main story only", () => {
    const html = render(<HomeNews front={front}>Gestiones</HomeNews>);
    expect(html.match(/Compartir<\/button>/g)).toHaveLength(1);
  });

  it("tells the administrator how the photo is shown", () => {
    const html = render(
      <NewsEditor post={null} categories={[]} onSaved={vi.fn()} onClose={vi.fn()} />,
    );
    expect(html).toContain("La foto se muestra completa");
    expect(html).toContain("1080 × 1080");
  });
});

describe("story addresses", () => {
  it("links by the title, and by the id while a story has no link yet", () => {
    const front = { lead: post("a", { slug: "brindis" }), rest: [post("b")] };
    const html = render(<HomeNews front={front}>Gestiones</HomeNews>);
    expect(html).toContain('href="/noticias/brindis"');
    expect(html).toContain('href="/noticias/b"');
  });
});
