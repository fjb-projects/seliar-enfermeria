import { renderToStaticMarkup } from "react-dom/server";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import type { AgentShiftChangeData } from "@/lib/agent-shift-changes";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: ComponentProps<"a"> & { to: string }) => <a href={to}>{children}</a>,
}));

import { AgentShiftChanges } from "./AgentShiftChanges";

type Row = AgentShiftChangeData["requests"][number];
const row = (change: Partial<Row> = {}): Row => ({
  id: "r1",
  requesterStaffId: "ana",
  requesterName: "Ana Pérez",
  requesterMobile: "Móvil 1",
  requesterEmail: "ana@example.org",
  counterpartStaffId: "luis",
  counterpartName: "Luis Gómez",
  counterpartMobile: "Móvil 2",
  coverage: "complete",
  guardDate: "2026-12-24",
  returnDate: "2026-12-30",
  partialStart: null,
  partialEnd: null,
  note: null,
  phase: "pending",
  version: 1,
  decisionAt: null,
  decisionByUserId: null,
  decisionReason: null,
  cancelledAt: null,
  cancellationByUserId: null,
  cancellationReason: null,
  createdAt: new Date("2026-12-22T12:00:00Z"),
  ...change,
});
const render = (staffId: string, requests: Row[], audits: AgentShiftChangeData["audits"] = []) =>
  renderToStaticMarkup(
    <AgentShiftChanges staffId={staffId} data={{ serviceDay: "2026-12-22", requests, audits }} />,
  );

describe("AgentShiftChanges", () => {
  it("names the other agent and the role from each side of the change", () => {
    const asRequester = render("ana", [row()]);
    expect(asRequester).toContain("Solicitó el cambio con Luis Gómez");
    expect(asRequester).toContain("24/12/2026");
    expect(asRequester).toContain("30/12/2026");
    expect(asRequester).toContain("Pendiente de decisión");
    expect(render("luis", [row()])).toContain("Es contraparte de Ana Pérez");
  });
  it("shows who resolved it and why, and marks expired requests", () => {
    const html = render(
      "ana",
      [row({ phase: "approved" }), row({ id: "r2", guardDate: "2026-12-20" })],
      [
        {
          id: "a1",
          requestId: "r1",
          actorUserId: "u1",
          actorName: "Coordinadora",
          action: "approved",
          occurredAt: new Date("2026-12-22T13:00:00Z"),
          reason: "Autorizado",
          versionBefore: 1,
          versionAfter: 2,
        },
      ],
    );
    expect(html).toContain("Aprobado");
    expect(html).toContain("Coordinadora");
    expect(html).toContain("Autorizado");
    expect(html).toContain("Sin resolución · Fecha vencida");
  });
  it("tells an empty history apart from one that could not be loaded", () => {
    expect(render("ana", [])).toContain("Este agente no tiene cambios de guardia registrados.");
    expect(renderToStaticMarkup(<AgentShiftChanges staffId="ana" data={null} />)).toContain(
      "No se pudieron cargar los cambios de guardia.",
    );
  });
});
