import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/hr-novelties.functions", () => ({
  addHrMotive: vi.fn(),
  downloadHrReport: vi.fn(),
  reopenHrReport: vi.fn(),
  saveHrNovelty: vi.fn(),
  sendHrReport: vi.fn(),
  voidHrNovelty: vi.fn(),
}));

import { buildSnapshot, type HrNovelty, type HrReportView } from "@/lib/hr-novelties";
import type { HrWorkspace } from "@/lib/hr-novelties.functions";
import { HrNoveltiesAdmin } from "./HrNoveltiesAdmin";

const novelty: HrNovelty = {
  id: "n1",
  version: 1,
  staffId: "s1",
  staffName: "Prueba, Ana",
  dni: "11111111",
  motiveKey: "54",
  motiveName: "Exámenes",
  article: "54",
  clause: null,
  startDate: "2026-12-28",
  endDate: null,
  note: null,
  presentFrom: null,
  inReport: true,
};
const downloaded: HrReportView = {
  date: "2026-12-28",
  status: "pending",
  snapshot: buildSnapshot("2026-12-28", "Resp.", [novelty]),
  events: [{ id: "e1", action: "downloaded", actorName: "Admin", occurredAt: new Date(0) }],
};
const base: HrWorkspace = {
  reportDate: "2026-12-28",
  report: null,
  changed: false,
  responsible: "Resp.",
  open: [novelty],
  upcoming: [],
  unconfirmed: null,
  motives: [],
  frequent: [],
  reports: [],
  hasMoreReports: false,
  skipped: [],
  reopenable: null,
};
const render = (workspace: Partial<HrWorkspace> = {}) =>
  renderToStaticMarkup(
    <HrNoveltiesAdmin
      workspace={{ ...base, ...workspace }}
      agents={[]}
      onChanged={async () => {}}
      onMoreReports={() => {}}
    />,
  );
const button = (html: string, label: string) =>
  html.match(/<button[^>]*>(?:(?!<\/button>).)*<\/button>/g)?.find((item) => item.includes(label));

describe("HR novelties screen", () => {
  it("asks for the download before marking the report as sent", () => {
    const html = render();
    expect(html).toContain("Parte del lunes 28 dic.");
    expect(html).toContain("1 novedad sin informar");
    expect(html).toContain("Sin descargar");
    expect(button(html, "Marcar como enviado")).toContain('disabled=""');
  });
  it("lets it be marked after the download and warns when it changed", () => {
    const state = { report: downloaded, reports: [downloaded] };
    const html = render(state);
    expect(html).toContain("Descargado 1 vez");
    expect(button(html, "Marcar como enviado")).not.toContain('disabled=""');
    expect(html).not.toContain("Cambió después");
    expect(render({ ...state, changed: true })).toContain("Cambió después de la última descarga");
  });
  it("shows a sent report with its content and where new ones go", () => {
    const report: HrReportView = { ...downloaded, status: "sent" };
    const html = render({ report, reports: [report], open: [], reopenable: report.date });
    expect(html).toContain("Lo que se informó");
    expect(html).toContain("Deshacer envío");
    expect(html).toContain("va en el próximo");
  });
  it("asks about an earlier report that was never confirmed", () => {
    const old = { ...downloaded, date: "2026-12-26" };
    const html = render({ reports: [old], unconfirmed: old.date });
    expect(html).toContain("El parte del 26 dic. se descargó y no figura como enviado.");
  });
  it("says from when a held novelty is presented", () => {
    const html = render({ open: [], upcoming: [{ ...novelty, presentFrom: "2027-01-04" }] });
    expect(html).toContain("Presentar desde el 04/01/2027");
  });
  it("disables the report when there is nothing to inform", () => {
    const html = render({ open: [] });
    expect(html).toContain("Todo informado");
    expect(button(html, "Preparar parte")).toContain('disabled=""');
  });
});
