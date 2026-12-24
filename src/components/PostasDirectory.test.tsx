import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Route as HomeRoute } from "../routes/index";
import { Route as DirectoryRoute } from "../routes/postas";
import { PostasDirectory } from "./PostasDirectory";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>{children}</a>
  ),
}));
vi.mock("@/components/SeliarNavigationProvider", () => ({
  useSeliarNavigation: () => ({ sessionStatus: "anonymous" }),
}));
vi.mock("@/lib/navigation-query-options", () => ({ navigationSessionQueryOptions: vi.fn() }));
vi.mock("@/lib/news.functions", () => ({ getNewsFront: vi.fn() }));

describe("Postas sanitarias", () => {
  it("places the directory link between Tu guardia and Gestiones on the public home", () => {
    vi.spyOn(HomeRoute, "useLoaderData").mockReturnValue({ news: null });
    const Home = HomeRoute.options.component!;
    const html = renderToStaticMarkup(<Home />);
    const linkPosition = html.indexOf('href="/postas"');

    expect(linkPosition).toBeGreaterThan(html.indexOf("Tu guardia"));
    expect(linkPosition).toBeLessThan(html.indexOf("Gestiones"));
    expect(html).toContain("Postas sanitarias");
    expect(html).not.toContain("Ubicaciones y cómo llegar.");
  });

  it("exposes the directory without a sign-in guard or unverified locations", () => {
    expect(DirectoryRoute.options.beforeLoad).toBeUndefined();
    const html = renderToStaticMarkup(<PostasDirectory posts={[]} />);
    expect(html).toContain("Postas sanitarias");
    expect(html).toContain("Todavía no hay ubicaciones publicadas.");
  });
});
