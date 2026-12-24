import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Route as HomeRoute } from "../routes/index";
import { Route as SipsalRoute } from "../routes/sipsal";
import { publicNavigationGroups, SeliarMobileNav } from "./SeliarMobileNav";
import { SipsalGuide } from "./SipsalGuide";
import { SipsalQuickAccess } from "./SipsalQuickAccess";

vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn(async () => []) }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children, ...props }: ComponentProps<"a"> & { to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useLocation: () => ({ pathname: "/" }),
}));
vi.mock("@/components/SeliarNavigationProvider", () => ({
  useSeliarNavigation: () => ({ sessionStatus: "anonymous" }),
}));
vi.mock("@/lib/navigation-query-options", () => ({ navigationSessionQueryOptions: vi.fn() }));
vi.mock("@/lib/news.functions", () => ({ getNewsFront: vi.fn() }));
vi.mock("@/lib/efa-guards.functions", () => ({ endEfaGuard: vi.fn(), listEfaGuards: vi.fn() }));

const WHATSAPP_HREF = 'href="https://wa.me/5491147898646?text=Hola"';
const ACCIDENT_HREF = 'href="tel:08003450804"';

describe("SIPSAL quick access", () => {
  it("sits at the top of Gestiones, above Horarios de guardia, on the public home", () => {
    vi.spyOn(HomeRoute, "useLoaderData").mockReturnValue({ news: null });
    const Home = HomeRoute.options.component!;
    const html = renderToStaticMarkup(<Home />);
    const triggerPosition = html.indexOf("SIPSAL");

    expect(triggerPosition).toBeGreaterThan(html.indexOf('id="gestiones-title"'));
    expect(triggerPosition).toBeLessThan(html.indexOf('href="/horarios"'));
  });

  it("starts collapsed so the home only shows the SIPSAL row", () => {
    const html = renderToStaticMarkup(<SipsalQuickAccess variant="home" />);

    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('href="/sipsal"');
    expect(html).not.toContain(WHATSAPP_HREF);
  });

  it("opens to the guide link and both contact channels", () => {
    const html = renderToStaticMarkup(<SipsalQuickAccess variant="menu" defaultOpen />);

    expect(html).toContain('aria-expanded="true"');
    expect(html.indexOf('href="/sipsal"')).toBeLessThan(html.indexOf(WHATSAPP_HREF));
    expect(html).toContain("Cómo se tramita");
    expect(html).toContain(WHATSAPP_HREF);
    expect(html).toContain("Enfermedad común");
    expect(html).toContain(ACCIDENT_HREF);
    expect(html).toContain("Accidente laboral");
  });

  it("links the desktop public navigation to the guide", () => {
    const guides = publicNavigationGroups.find(({ id }) => id === "guias");

    expect(guides?.items.map(({ to }) => to)).toContain("/sipsal");
    expect(renderToStaticMarkup(<SeliarMobileNav />)).toContain('data-public-menu="guias"');
  });
});

describe("SIPSAL guide page", () => {
  it("is public", () => {
    expect(SipsalRoute.options.beforeLoad).toBeUndefined();
  });

  it("presents the channels, the six steps, the special cases, the stages and the PDF", () => {
    const html = renderToStaticMarkup(<SipsalGuide />);

    expect(html).toContain(WHATSAPP_HREF);
    expect(html).toContain(ACCIDENT_HREF);
    for (let step = 1; step <= 6; step += 1) expect(html).toContain(`Paso ${step} de 6`);
    for (const situation of [
      "Licencias de corta duración",
      "Licencias de larga duración",
      "Discrepancia en los días otorgados",
      "Cuidado de familiar enfermo",
      "Trabajadoras gestantes",
      "Internación o urgencia crítica",
    ]) {
      expect(html).toContain(situation);
    }
    expect(html).not.toContain("Implementación por etapas");
    expect(html).not.toContain("Etapa 1");
    expect(html).toContain('href="/sipsal/instructivo-sipsal-santa-fe.pdf"');
    expect(html).toContain("download");
    expect(html).not.toContain("licencia por salud");
    expect(html).toContain("enfermedad o un accidente laboral");
    expect(renderToStaticMarkup(<SipsalQuickAccess variant="home" />)).toContain(
      "Enfermedad y accidente laboral",
    );
  });
});
