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

import { AgentDirectory, appliedFilters, filterAgents } from "./AgentDirectory";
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
  const ids = (...args: Parameters<typeof filterAgents>) => filterAgents(...args).map((a) => a.id);
  const roster = [
    agent({ id: "a", name: "A", operationalStatus: "SI", registrationNumber: "10 L" }),
    agent({ id: "b", name: "B", operationalStatus: "NO", registrationNumber: "11" }),
    agent({ id: "c", name: "C", operationalStatus: null, isActive: false }),
  ];
  it("filters reemplazantes, those with E. first", () => {
    const staff = [
      agent({ id: "bare", name: "A", employmentStatus: "REEMPLAZANTE" }),
      agent({ id: "ranked", name: "Z", employmentStatus: "REEMPLAZO E.70" }),
      agent({ id: "planta", name: "B", employmentStatus: "TITULAR TD" }),
      agent({ id: "blank", name: "C", employmentStatus: null }),
    ];
    expect(ids(staff, "", { replacement: "any" })).toEqual(["ranked", "bare"]);
    expect(ids(staff, "", { replacement: "ranked" })).toEqual(["ranked"]);
    expect(ids(staff, "", { replacement: "unranked" })).toEqual(["bare"]);
    expect(ids(staff, "")).toEqual(["bare", "planta", "blank", "ranked"]);
  });
  it("sorts every agent by name", () => {
    expect(ids(agents, "")).toEqual(["a", "c", "b"]);
  });
  it("searches by name ignoring accents, by DNI and by registration number", () => {
    expect(ids(agents, "angel")).toEqual(["a"]);
    expect(ids(agents, "3333")).toEqual(["c"]);
    expect(ids(agents, "mat-7")).toEqual(["b"]);
  });
  it("filters by operational condition, leaving unknown ones out of both", () => {
    expect(ids(roster, "", { condition: "operative" })).toEqual(["a"]);
    expect(ids(roster, "", { condition: "not-operative" })).toEqual(["b"]);
  });
  it("tells graduates from the rest and combines both filters", () => {
    expect(ids(roster, "", { degree: "degree" })).toEqual(["a"]);
    expect(ids(roster, "", { degree: "no-degree" })).toEqual(["b", "c"]);
    expect(ids(roster, "", { condition: "not-operative", degree: "degree" })).toEqual([]);
  });
});

describe("AgentDirectory", () => {
  it("links every agent to its own panel with identity", () => {
    const html = renderToStaticMarkup(<AgentDirectory agents={agents} />);
    expect(html).toContain('href="/admin-usuarios/a"');
    expect(html).toContain('href="/admin-usuarios/b"');
    expect(html).toContain("Enfermería");
    expect(html).toContain("Inactivo");
    expect(html).toContain("3 de 3 agentes");
  });
  it("lists the employment status instead of the compensatory balance", () => {
    const html = renderToStaticMarkup(
      <AgentDirectory agents={[agent({ employmentStatus: "TITULAR TD", balanceMinutes: 150 })]} />,
    );
    // Once in the phone line and once in the desktop column.
    expect(html.match(/TITULAR TD/g)).toHaveLength(2);
    expect(html).toContain(">Revista<");
    expect(html).not.toContain("2 h 30 min");
    expect(html).not.toContain("Ver agente");
  });
  it("keeps the filters behind one button on phones", () => {
    const html = renderToStaticMarkup(<AgentDirectory agents={agents} />);
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-controls="agent-filters"/);
    expect(html).toContain("Filtrar");
    expect(html).toMatch(/id="agent-filters" class="hidden @xl\/main:contents"/);
  });
  it("names the applied filters, so a folded panel never hides them", () => {
    expect(appliedFilters({ condition: "all", degree: "all", replacement: "all" })).toEqual([]);
    expect(
      appliedFilters({ condition: "not-operative", degree: "degree", replacement: "ranked" }),
    ).toEqual([
      { key: "condition", label: "No operativos" },
      { key: "degree", label: "Licenciados" },
      { key: "replacement", label: "Reemplazantes con E." },
    ]);
  });
  it("offers call, WhatsApp and copy only for agents with a phone", () => {
    const html = renderToStaticMarkup(
      <AgentDirectory
        agents={[
          agent({ id: "p", name: "Con Prueba", contactPhone: "0342 15-5550123" }),
          agent({}),
        ]}
      />,
    );
    // Once under the name on phones and once in the desktop column.
    expect(html.match(/href="tel:03425550123"/g)).toHaveLength(2);
    expect(html.match(/href="https:\/\/wa\.me\/5493425550123"/g)).toHaveLength(2);
    expect(html.match(/aria-label="Copiar el número de Con Prueba"/g)).toHaveLength(2);
    expect(html).not.toContain("número de Agent");
  });
  it("keeps the phone actions outside the link to the agent", () => {
    const html = renderToStaticMarkup(
      <AgentDirectory agents={[agent({ contactPhone: "3425550123" })]} />,
    );
    expect(html).not.toMatch(/<a [^>]*>(?:(?!<\/a>).)*<(?:a|button)[ >]/);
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
  it("tells operative agents from non operative ones, without guessing", () => {
    const html = renderToStaticMarkup(
      <AgentDirectory
        agents={[" sí ", "NO", null, "SIN DATOS"].map((operationalStatus, index) =>
          agent({ id: String(index), operationalStatus }),
        )}
      />,
    );
    expect(html.match(/>Operativo</g)).toHaveLength(1);
    expect(html.match(/>No operativo</g)).toHaveLength(1);
  });
  it("offers both filters", () => {
    const html = renderToStaticMarkup(<AgentDirectory agents={agents} />);
    for (const label of ["Operativos", "No operativos", "Licenciados", "Enfermeros"]) {
      expect(html).toContain(`>${label}<`);
    }
    expect(html).not.toContain(">Activos<");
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
