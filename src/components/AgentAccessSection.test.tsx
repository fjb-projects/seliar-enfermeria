import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/staff-account-link.functions", () => ({
  linkStaffAccount: vi.fn(),
  unlinkStaffAccount: vi.fn(),
}));
vi.mock("@/components/AccountAdminForm", () => ({
  AccountAdminForm: ({ initialName, initialEmail }: Record<string, string>) => (
    <p>
      Create account for {initialName} {initialEmail}
    </p>
  ),
}));
vi.mock("@/components/AccountAdminList", () => ({
  AccountAdminList: ({ accounts }: { accounts: { id: string }[] }) => (
    <p>Managing {accounts.map((account) => account.id).join(",")}</p>
  ),
}));

import { AgentAccessSection } from "./AgentAccessSection";
import type { StaffView } from "@/lib/compensatory-bank.functions";

const staff = { id: "staff-1", name: "Agente Prueba", email: "Agente@example.test" } as StaffView;
const account = (id: string, email: string) => ({
  id,
  name: id,
  email,
  isActive: true,
  version: 1,
  roles: [],
});
const accounts = [
  account("user-1", "otro@example.test"),
  account("user-2", "agente@example.test"),
  account("user-3", "tercero@example.test"),
];
const render = (links: { staffId: string; userId: string }[] | null) =>
  renderToStaticMarkup(
    <AgentAccessSection
      staff={staff}
      accounts={accounts}
      links={links}
      actorId="admin"
      onChanged={async () => true}
    />,
  );

describe("AgentAccessSection", () => {
  it("manages only the linked account", () => {
    const html = render([{ staffId: "staff-1", userId: "user-1" }]);
    expect(html).toContain("Managing user-1<");
    expect(html).toContain("Desvincular cuenta");
    expect(html).not.toContain("Create account for");
  });
  it("offers free accounts, preselecting a matching email, or creating one", () => {
    const html = render([{ staffId: "staff-9", userId: "user-3" }]);
    expect(html).toMatch(/<option value="user-2" selected="">[^<]*mismo correo/);
    expect(html).toContain('value="user-1"');
    expect(html).not.toContain('value="user-3"');
    expect(html).toContain("Vincular cuenta");
    expect(html).toContain("Create account for Agente Prueba Agente@example.test");
  });
  it("says so when links cannot be read", () => {
    const html = render(null);
    expect(html).toContain("no está disponible");
    expect(html).not.toContain("Vincular cuenta");
  });
});
