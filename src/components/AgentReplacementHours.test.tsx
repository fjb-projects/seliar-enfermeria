import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/replacement-hours.functions", () => ({
  addReplacementHours: vi.fn(),
  voidReplacementHours: vi.fn(),
}));

import { AgentReplacementHours } from "./AgentReplacementHours";
import type { ReplacementAgentView } from "@/lib/replacement-hours.functions";

const guard = {
  date: "2027-01-03",
  unit: "Móvil 3",
  startMinute: 480,
  endMinute: 1920,
  minutes: 1440,
  discounts: true,
};
const entry = {
  id: "e1",
  staffId: "r1",
  kind: "causal" as const,
  date: "2027-01-02",
  detail: "LAO, 15 días",
  minutes: 720,
  createdByName: "Admin",
  createdAt: new Date(0),
  voidedAt: null,
  voidedByName: null,
  voidReason: null,
};
const data: ReplacementAgentView = {
  loadedMinutes: 720,
  workedMinutes: 1440,
  balanceMinutes: -720,
  lastGuardDate: "2027-01-03",
  guards: [guard, { ...guard, date: "2026-12-30", unit: "Móvil 9", discounts: false }],
  planned: [{ ...guard, date: "2027-01-07", unit: "Móvil 5", discounts: false }],
  entries: [
    entry,
    {
      ...entry,
      id: "e2",
      voidedAt: new Date(0),
      voidedByName: "Otro",
      voidReason: "Repetida",
    },
  ],
};
const render = (view: ReplacementAgentView | null, employmentStatus = "REEMPLAZANTE") =>
  renderToStaticMarkup(
    <AgentReplacementHours staff={{ id: "r1", employmentStatus }} data={view} onSaved={() => {}} />,
  );

describe("AgentReplacementHours", () => {
  it("shows the balance against, the last guard and where each guard was worked", () => {
    const html = render(data);
    for (const text of ["−12 h", "03/01/2027", "Móvil 3", "08:00 a 08:00", "LAO, 15 días"])
      expect(html).toContain(text);
  });
  it("keeps planned and earlier guards apart from the worked ones", () => {
    const html = render(data);
    const [planned, worked, earlier] = [
      "Guardias previstas (no descuentan)",
      "Guardias trabajadas",
      "Guardias anteriores al 01/01/2027",
    ].map((title) => html.indexOf(title));
    expect(html.indexOf("Móvil 5")).toBeGreaterThan(planned!);
    expect(html.indexOf("Móvil 5")).toBeLessThan(worked!);
    expect(html.indexOf("Móvil 9")).toBeGreaterThan(earlier!);
  });
  it("keeps a voided entry with its reason and offers to void only the current one", () => {
    const html = render(data);
    expect(html).toContain("Anulado por Otro: Repetida");
    expect(html.match(/>Anular</g)).toHaveLength(1);
  });
  it("loads hours only for a reemplazante", () => {
    expect(render(data)).toContain("Cargar horas");
    expect(render(data, "TITULAR TD")).not.toContain("Cargar horas");
  });
  it("says when the hours could not be loaded", () => {
    expect(render(null)).toContain("No se pudieron cargar las horas de reemplazo");
  });
});
