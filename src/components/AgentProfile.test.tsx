import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/compensatory-bank.functions", () => ({}));
vi.mock("@/components/CompensatoryHistoryPanel", () => ({
  CompensatoryHistoryPanel: ({
    staff,
    requests,
  }: {
    staff: { id: string };
    requests: unknown[];
  }) => (
    <p>
      History of {staff.id} with {requests.length} requests
    </p>
  ),
}));

import { AgentProfile } from "./AgentProfile";
import type { StaffView } from "@/lib/compensatory-bank.functions";

const staff = {
  id: "a1",
  dni: "11111111",
  name: "Agente Prueba",
  email: "agente@example.test",
  registrationNumber: "MAT-7",
  employmentStatus: "Planta",
  jobRole: "Enfermería",
  region: "Santa Fe",
  contactPhone: "000",
  workplace: "Base 1",
  operationalStatus: "SI",
  operationalRole: "Móvil",
  isActive: true,
  balanceMinutes: 90,
  monthlyLimitMinutes: 1440,
} as StaffView;

describe("AgentProfile", () => {
  it("shows every stored field, the balance and the compensatory history", () => {
    const html = renderToStaticMarkup(<AgentProfile staff={staff} requests={[]} />);
    for (const value of [
      "11111111",
      "agente@example.test",
      "MAT-7",
      "Planta",
      "Enfermería",
      "Santa Fe",
      "000",
      "Base 1",
      "Móvil",
      "1 h 30 min",
      "History of a1 with 0 requests",
    ]) {
      expect(html).toContain(value);
    }
  });
  it("adds the shift changes tab only when the page provides it", () => {
    const html = renderToStaticMarkup(
      <AgentProfile staff={staff} requests={[]} shiftChanges={<p>Changes of a1</p>} />,
    );
    expect(html).toContain(">Cambios de guardia<");
    expect(html).toContain("Changes of a1");
    expect(renderToStaticMarkup(<AgentProfile staff={staff} requests={[]} />)).not.toContain(
      ">Cambios de guardia<",
    );
  });
  it("adds the replacement tab only when the page provides it", () => {
    const html = renderToStaticMarkup(
      <AgentProfile staff={staff} requests={[]} replacement={<p>Hours of a1</p>} />,
    );
    expect(html).toContain(">Reemplazos<");
    expect(html).toContain("Hours of a1");
    expect(renderToStaticMarkup(<AgentProfile staff={staff} requests={[]} />)).not.toContain(
      ">Reemplazos<",
    );
  });
  it("badges the operational condition instead of the roster state", () => {
    const html = renderToStaticMarkup(<AgentProfile staff={staff} requests={[]} />);
    expect(html).toContain(">Operativo<");
    expect(html).not.toContain(">Activo<");
    expect(html).toContain("Condición operativa");
    expect(
      renderToStaticMarkup(
        <AgentProfile staff={{ ...staff, operationalStatus: "NO" }} requests={[]} />,
      ),
    ).toContain(">No operativo<");
  });
  it("marks missing values instead of leaving blanks", () => {
    const html = renderToStaticMarkup(
      <AgentProfile staff={{ ...staff, email: null, isActive: false }} requests={[]} />,
    );
    expect(html).toContain("Sin dato");
    expect(html).toContain("Inactivo");
  });
});
