import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ShiftChangeRequestDetail,
  ShiftChangeWorkspace,
  type ShiftChangeWorkspaceData,
} from "./ShiftChangeWorkspace";

type Row = ShiftChangeWorkspaceData["requests"][number];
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
const data = (request: Row, counterpartEmail: string | null = null): ShiftChangeWorkspaceData => ({
  serviceDay: "2026-12-22",
  staff: [
    { id: "ana", name: "Ana Pérez", email: null, isActive: true, version: 1 },
    { id: "luis", name: "Luis Gómez", email: counterpartEmail, isActive: true, version: 1 },
  ],
  requests: [request],
  audits: [],
});
const detail = (request: Row, counterpartEmail: string | null = null) =>
  renderToStaticMarkup(
    <ShiftChangeRequestDetail
      request={request}
      data={data(request, counterpartEmail)}
      busy={false}
      setBusy={() => {}}
      refresh={async () => true}
      onCancelled={() => {}}
    />,
  );

describe("shift change workspace", () => {
  it("lists a pending change with both agents and its dates", () => {
    const html = renderToStaticMarkup(<ShiftChangeWorkspace initialData={data(row())} />);
    expect(html).toContain("Pendientes de decisión (1)");
    expect(html).toContain("Ana Pérez");
    expect(html).toContain("Luis Gómez");
    expect(html).toContain("24/12/2026");
    expect(html).toContain("Revisar");
  });
  it("keeps an expired request as history, without a decision", () => {
    const expired = row({ guardDate: "2026-12-20" });
    const html = renderToStaticMarkup(<ShiftChangeWorkspace initialData={data(expired)} />);
    expect(html).toContain("Pendientes de decisión (0)");
    expect(html).toContain("Sin resolución · Fecha vencida");
    expect(detail(expired)).not.toContain("<form");
  });
  it("shows the counterpart's profile email, or that there is none", () => {
    const shown = (html: string) =>
      html.match(/Correo de la contraparte<\/dt><dd[^>]*>([^<]*)</)?.[1];
    expect(shown(detail(row(), "luis@example.org"))).toBe("luis@example.org");
    expect(shown(detail(row()))).toBe("Sin correo registrado");
  });
  it("treats the counterpart's email as optional when the profile has none", () => {
    const html = detail(row());
    expect(html).toContain("(opcional, sin correo registrado)");
    expect(html).toContain('aria-label="Correo de quien solicita"');
    expect(html).not.toContain('aria-label="Correo de contraparte"');
  });
  it("proposes the counterpart's registered email", () => {
    const html = detail(row(), "luis@example.org");
    expect(html).toContain('aria-label="Correo de contraparte"');
    expect(html).toContain("luis@example.org");
    expect(html).not.toContain("sin correo registrado");
  });
  it("warns when the typed address is not the one in the profile", () => {
    const request = row();
    const workspace = data(request);
    const render = (email: string) => {
      workspace.staff[0]!.email = email;
      return renderToStaticMarkup(
        <ShiftChangeRequestDetail
          request={request}
          data={workspace}
          busy={false}
          setBusy={() => {}}
          refresh={async () => true}
          onCancelled={() => {}}
        />,
      );
    };
    expect(render("real@example.org")).toContain("No coincide con el correo de la ficha");
    expect(render("ANA@example.org")).not.toContain("sin verificar");
  });
  it("does not offer to send an earlier approval after cancelling", () => {
    const decided = { decisionAt: new Date("2026-12-22T13:00:00Z"), version: 2 };
    expect(detail(row({ ...decided, phase: "approved" }))).toContain("Correos de resolución");
    expect(detail(row({ ...decided, phase: "cancelled" }))).not.toContain("Correos de resolución");
  });
  it("offers only cancellation once approved and nothing once cancelled", () => {
    const approved = detail(row({ phase: "approved", version: 2 }));
    expect(approved).toContain("Cancelar cambio aprobado");
    expect(approved).not.toContain("shift-decision");
    expect(detail(row({ phase: "cancelled", version: 3 }))).not.toContain("<form");
  });
});
