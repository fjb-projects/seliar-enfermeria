import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    children,
    ...props
  }: {
    to: string;
    params?: { agentId: string };
    children: React.ReactNode;
  }) => (
    <a href={params ? to.replace("$agentId", params.agentId) : to} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/compensatory-bank.functions", () => ({}));

import { AgentDirectory, filterAgents } from "./AgentDirectory";
import type { StaffView } from "@/lib/compensatory-bank.functions";

const agent = (overrides: Partial<StaffView>) =>
  ({
    id: "a1",
    dni: "11111111",
    name: "Agent",
    email: null,
    registrationNumber: null,
    jobRole: null,
    workplace: null,
    isActive: true,
    balanceMinutes: 0,
    ...overrides,
  }) as StaffView;

const agents = [
  agent({ id: "b", name: "Zulma Prueba", dni: "22222222", registrationNumber: "MAT-7" }),
  agent({ id: "a", name: "Ángel Ejemplo", balanceMinutes: 150, jobRole: "Enfermería" }),
  agent({ id: "c", name: "Beto Inactivo", dni: "33333333", isActive: false }),
];

describe("filterAgents", () => {
  it("sorts every agent by name", () => {
    expect(filterAgents(agents, "", "all").map((a) => a.id)).toEqual(["a", "c", "b"]);
  });
  it("searches by name ignoring accents, by DNI and by registration number", () => {
    expect(filterAgents(agents, "angel", "all").map((a) => a.id)).toEqual(["a"]);
    expect(filterAgents(agents, "3333", "all").map((a) => a.id)).toEqual(["c"]);
    expect(filterAgents(agents, "mat-7", "all").map((a) => a.id)).toEqual(["b"]);
  });
  it("filters by active state", () => {
    expect(filterAgents(agents, "", "active").map((a) => a.id)).toEqual(["a", "b"]);
    expect(filterAgents(agents, "", "inactive").map((a) => a.id)).toEqual(["c"]);
  });
});

describe("AgentDirectory", () => {
  it("links every agent to its own panel with identity and balance", () => {
    const html = renderToStaticMarkup(<AgentDirectory agents={agents} />);
    expect(html).toContain('href="/admin-usuarios/a"');
    expect(html).toContain('href="/admin-usuarios/b"');
    expect(html).toContain("Enfermería");
    expect(html).toContain("2 h 30 min");
    expect(html).toContain("Inactivo");
    expect(html).toContain("3 de 3 agentes");
  });
  it("marks which agents have platform access", () => {
    const html = renderToStaticMarkup(
      <AgentDirectory agents={agents} access={{ a: "active", b: "disabled" }} />,
    );
    expect(html.match(/Con acceso/g)).toHaveLength(1);
    expect(html.match(/Acceso deshabilitado/g)).toHaveLength(1);
  });
  it("badges only agents whose registration carries the degree mark", () => {
    const html = renderToStaticMarkup(
      <AgentDirectory agents={[agent({ id: "l", registrationNumber: "123 L" }), agent({})]} />,
    );
    expect(html.match(/>Lic\.</g)).toHaveLength(1);
  });
  it("keeps the add action available, even with an empty roster", () => {
    for (const list of [agents, []]) {
      expect(
        renderToStaticMarkup(<AgentDirectory agents={list} actions={<button>Add</button>} />),
      ).toContain("<button>Add</button>");
    }
  });
  it("explains an empty roster", () => {
    expect(renderToStaticMarkup(<AgentDirectory agents={[]} />)).toContain(
      "Todavía no hay agentes registrados.",
    );
  });
});
