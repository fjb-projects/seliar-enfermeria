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
