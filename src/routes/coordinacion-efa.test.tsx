import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { isRedirect } from "@tanstack/react-router";
import { describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({
  navigate: vi.fn(),
  onSearchChange: null as null | ((next: Record<string, unknown>) => void),
}));

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  createFileRoute: () => (options: unknown) => ({
    options,
    useRouteContext: () => ({
      session: {
        user: { id: "admin-1", name: "Admin Example", email: "admin@example.test" },
        roles: ["admin"],
        expiresAt: "2030-01-01T00:00:00Z",
      },
    }),
    useLoaderData: () => ({ guards: [], bases: [], institutions: [] }),
    useSearch: () => ({}),
    useNavigate: () => page.navigate,
  }),
  useRouter: () => ({ invalidate: vi.fn() }),
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/SeliarNavigationProvider", () => ({
  useSeliarNavigation: () => ({ requestLogout: vi.fn(), logoutPending: false, logoutError: "" }),
}));
vi.mock("@/components/EfaCoordinationPanel", () => ({
  EfaCoordinationPanel: (props: {
    catalogs: ReactNode;
    onSearchChange: (next: Record<string, unknown>) => void;
  }) => {
    page.onSearchChange = props.onSearchChange;
    return <div>Guard panel{props.catalogs}</div>;
  },
}));
vi.mock("@/components/AdminBaseCatalog", () => ({ AdminBaseCatalog: () => <p>Bases</p> }));
vi.mock("@/components/AdminInstitutionCatalog", () => ({
  AdminInstitutionCatalog: () => <p>Institutions</p>,
}));
vi.mock("@/components/AdminStaffingPlan", () => ({ AdminStaffingPlan: () => <p>Staffing</p> }));
vi.mock("@/lib/efa-guard-oversight.functions", () => ({
  listEfaGuardOversight: vi.fn(),
  listEfaGuardServices: vi.fn(),
}));
vi.mock("@/lib/efa-guards.functions", () => ({ correctEfaGuardEnd: vi.fn() }));
vi.mock("@/lib/auth.functions", () => ({ readSession: vi.fn(), signOut: vi.fn() }));
vi.mock("@/lib/efa-bases.functions", () => ({ listAdminBases: vi.fn() }));
vi.mock("@/lib/efa-institutions.functions", () => ({ listAdminInstitutions: vi.fn() }));
vi.mock("@/lib/efa-panel.functions", () => ({ getEfaPanelSummary: vi.fn() }));

import { resolveCoordinationSession, Route } from "./coordinacion-efa";

const session = (roles: string[]) => ({
  user: { id: "user-1", name: "Ana Example", email: "ana@example.test" },
  roles,
  expiresAt: "2026-10-07T12:00:00.000Z",
});

function redirectHref(run: () => unknown) {
  try {
    run();
  } catch (error) {
    if (isRedirect(error)) return error.options.href;
    throw error;
  }
  return null;
}

describe("EFA coordination route access", () => {
  it("sends anonymous visitors to login with a return path", () => {
    expect(redirectHref(() => resolveCoordinationSession({ status: "anonymous" }))).toBe(
      "/login?returnTo=%2Fcoordinacion-efa",
    );
  });

  it("sends non-administrators back to the panel", () => {
    expect(
      redirectHref(() =>
        resolveCoordinationSession({ status: "authenticated", session: session(["efa"]) }),
      ),
    ).toBe("/panel");
  });

  it("admits administrators with their session", () => {
    expect(
      resolveCoordinationSession({ status: "authenticated", session: session(["admin"]) }),
    ).toEqual({ session: session(["admin"]) });
  });

  it("fails when the session cannot be verified", () => {
    expect(() => resolveCoordinationSession({ status: "unavailable" })).toThrow(
      "Session could not be verified",
    );
  });
});

describe("EFA catalogs", () => {
  it("loads and renders the catalogs inside Coordinación EFA", () => {
    const route = readFileSync("src/routes/coordinacion-efa.tsx", "utf8");
    expect(route).toContain("listAdminInstitutions()");
    expect(route).toContain("<AdminInstitutionCatalog initialInstitutions={institutions} />");
    expect(route).toContain("<AdminBaseCatalog initialBases={bases} />");
    expect(route).toContain("<AdminStaffingPlan bases={bases} />");
  });
});

describe("EFA coordination frame", () => {
  const render = () => {
    const Page = Route.options.component!;
    return renderToStaticMarkup(<Page />);
  };

  it("uses the shared coordination sidebar with the EFA entry as current", () => {
    const html = render();
    expect(html).toContain('<aside aria-label="Coordinación"');
    expect(html).toMatch(/href="\/coordinacion-efa"[^>]*aria-current="page"/);
    expect(html).toContain('href="/admin-usuarios"');
    expect(html).toContain('href="/coordinacion/compensatorios"');
    expect(html).toContain("@container/main");
    expect(html).toContain("Guard panel");
  });

  it("drops the desktop title block and keeps the account top bar", () => {
    const html = render();
    expect(html).toContain('aria-label="Cuenta de Admin Example"');
    expect(html).not.toMatch(/mx-auto hidden w-full [^"]*md:block/);
    expect(html).toContain("md:min-h-0");
  });

  it("keeps writing filter changes to the URL", () => {
    render();
    page.onSearchChange!({ status: "open" });
    expect(page.navigate).toHaveBeenCalledWith({ search: { status: "open" }, replace: true });
  });
});
