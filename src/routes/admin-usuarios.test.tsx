import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({
    options,
    useRouteContext: () => ({
      session: {
        user: { id: "admin-1", name: "Admin", email: "admin@example.test" },
        roles: ["admin"],
        expiresAt: "2030-01-01T00:00:00Z",
      },
    }),
    useLoaderData: () => ({
      agents: [],
      links: [],
      accounts: [],
    }),
  }),
  redirect: vi.fn(),
  useRouter: () => ({ invalidate: vi.fn() }),
  Outlet: () => <p>Child page</p>,
  Link: ({ to, children, ...props }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/SeliarNavigationProvider", () => ({
  useSeliarNavigation: () => ({ requestLogout: vi.fn(), logoutPending: false, logoutError: "" }),
}));
vi.mock("@/lib/staff-account-link.functions", () => ({ listStaffAccountLinks: vi.fn() }));
vi.mock("@/lib/replacement-hours.functions", () => ({ getReplacementOverview: vi.fn() }));
vi.mock("@/lib/accounts.functions", () => ({ listAccounts: vi.fn() }));
vi.mock("@/lib/compensatory-bank.functions", () => ({ listCompensatoryStaff: vi.fn() }));
vi.mock("@/lib/auth.functions", () => ({ readSession: vi.fn() }));
vi.mock("@/components/AgentDirectory", () => ({
  AgentDirectory: ({ actions }: { actions?: React.ReactNode }) => (
    <div>Agent directory{actions}</div>
  ),
}));
vi.mock("@/components/AgentToolDialog", () => ({ AgentToolDialog: () => <p>Add agent</p> }));
vi.mock("@/components/AccountAdminForm", () => ({ AccountAdminForm: () => <p>Account form</p> }));
vi.mock("@/components/AccountAdminList", () => ({ AccountAdminList: () => <p>Account list</p> }));

import { redirect } from "@tanstack/react-router";
import { readSession } from "@/lib/auth.functions";
import { Route } from "./admin-usuarios";
import { Route as IndexRoute } from "./admin-usuarios.index";

const source = (file: string) => readFileSync(resolve(process.cwd(), "src/routes", file), "utf8");

describe("agent pages scope", () => {
  it("guards by administrator role and leaves EFA catalogs to Coordinación EFA", () => {
    expect(source("admin-usuarios.tsx")).toContain("isAdministrator(session.roles)");
    expect(source("admin-usuarios.index.tsx")).not.toContain("Catalog");
  });
});

describe("accounts coordination layout", () => {
  it("retains the coordination sidebar around the child pages", () => {
    const Page = Route.options.component!;
    const html = renderToStaticMarkup(<Page />);
    expect(html.includes('<aside aria-label="Coordinación"')).toBe(true);
    expect(html).toMatch(/href="\/admin-usuarios"[^>]*aria-current="page"/);
    expect(html.includes('href="/coordinacion/compensatorios"')).toBe(true);
    expect(html.includes("Child page")).toBe(true);
  });

  it("offers agents and accounts at the existing URL", () => {
    const Page = IndexRoute.options.component!;
    const html = renderToStaticMarkup(<Page />);
    expect(html.includes("Agent directory")).toBe(true);
    expect(html.includes("Add agent")).toBe(true);
    expect(html.includes("Account form")).toBe(true);
    expect(html.includes("Account list")).toBe(true);
  });
});

describe("access state freshness", () => {
  it("never copies loader accounts into component state", () => {
    expect(source("admin-usuarios.index.tsx")).not.toContain("useState");
    expect(source("admin-usuarios.index.tsx")).toContain("invalidate({ sync: true })");
    expect(source("admin-usuarios.$agentId.tsx")).toContain("invalidate({ sync: true })");
  });
});

describe("agent pages guard", () => {
  const beforeLoad = Route.options.beforeLoad as () => Promise<unknown>;

  it.each([
    ["anonymous visitors", null, "/login?returnTo=%2Fadmin-usuarios"],
    ["non administrators", { roles: ["efa"] }, "/panel"],
  ])("redirects %s before any child page loads", async (_, session, href) => {
    vi.mocked(readSession).mockResolvedValueOnce(session as never);
    vi.mocked(redirect).mockImplementationOnce((options) => options as never);
    await expect(beforeLoad()).rejects.toEqual({ href });
  });
});
