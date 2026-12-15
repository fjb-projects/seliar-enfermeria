import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PostasDirectory } from "./PostasDirectory";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

const post = {
  id: "6bbf07e3-40c2-41ea-b6d4-b315f7822e9a",
  name: "Posta de prueba",
  address: "Calle de prueba 123",
  latitude: -31.6,
  longitude: -60.7,
};

describe("public post locations", () => {
  it("renders the stored address and builds a Maps directions link from the coordinates", () => {
    const html = renderToStaticMarkup(<PostasDirectory posts={[post]} />);
    expect(html).toContain(post.address);
    expect(html).toContain("Cómo llegar");
    expect(html).toContain("https://www.google.com/maps/dir/?api=1&amp;destination=-31.6%2C-60.7");
  });

  it("leaves the address visible on a shareable detail even without coordinates", () => {
    const html = renderToStaticMarkup(
      <PostasDirectory
        selectedId={post.id}
        posts={[{ ...post, latitude: null, longitude: null }]}
      />,
    );
    expect(html).toContain(post.address);
    expect(html).toContain("Copiar enlace");
    expect(html).not.toContain("Cómo llegar");
  });

  it("does not render another location when the shared record is not public", () => {
    const html = renderToStaticMarkup(
      <PostasDirectory selectedId="8bbc07e3-40c2-41ea-b6d4-b315f7822e9a" posts={[post]} />,
    );
    expect(html).toContain("Esta posta no está disponible.");
    expect(html).not.toContain(post.address);
  });
});

describe("public directory order", () => {
  it("lists posts by number and counts the published posts", () => {
    const posts = ["Móvil 15", "Móvil 1", "Móvil 12", "Móvil 11"].map((name, index) => ({
      ...post,
      id: `6bbf07e3-40c2-41ea-b6d4-b315f7822e9${index}`,
      name,
    }));
    const html = renderToStaticMarkup(<PostasDirectory posts={posts} />);
    const order = ["Posta 1<", "Posta 11<", "Posta 12<", "Posta 15<"].map((name) =>
      html.indexOf(name),
    );

    expect(order.every((position) => position >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain("4 postas publicadas");
    expect(html).toContain("Busca por móvil o calle");
  });
});

describe("ambulance post card", () => {
  const posts = ["Móvil 1", "Móvil 12", "Móvil 107"].map((name, index) => ({
    ...post,
    id: `7cbf07e3-40c2-41ea-b6d4-b315f7822e9${index}`,
    name,
    latitude: [-31.6, -31.61, -31.62][index]!,
  }));
  const html = renderToStaticMarkup(<PostasDirectory posts={posts} />);
  const cards = html.split("<article").slice(1);

  it("titles each card with the post number and paints it over the panel as hidden text", () => {
    expect(cards).toHaveLength(3);
    expect(cards[1]).toContain("Posta 12</");
    expect(cards[1]).toMatch(/aria-hidden="true"[^>]*>(<span[^>]*>)?12</);
    expect(cards[2]).toMatch(/aria-hidden="true"[^>]*>(<span[^>]*>)?107</);
  });

  it("opens the same Maps link in a new tab from a labelled button", () => {
    expect(cards[1]).toContain('aria-label="Cómo llegar a la Posta 12"');
    expect(cards[1]).toContain('target="_blank"');
    expect(cards[1]).toContain(
      "https://www.google.com/maps/dir/?api=1&amp;destination=-31.61%2C-60.7",
    );
  });

  it("shares one decorative image with fixed size, lazy from the third card", () => {
    for (const card of cards) {
      expect(card).toContain('src="/postas/ambulancia-sies.png"');
      expect(card).toMatch(
        /alt=""[^>]*width="360"[^>]*height="240"|width="360"[^>]*height="240"[^>]*alt=""/,
      );
    }
    expect(cards[0]).not.toContain('loading="lazy"');
    expect(cards[1]).not.toContain('loading="lazy"');
    expect(cards[2]).toContain('loading="lazy"');
  });
});
