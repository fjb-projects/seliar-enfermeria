import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CompensatoryPeriodImportPanel } from "./CompensatoryPeriodImportPanel";
import { PERIOD_DETAIL_KIND, PERIOD_IMPORT_FORMAT } from "@/lib/compensatory-period-import";

const detail = {
  kind: PERIOD_DETAIL_KIND,
  period: "2026-01",
  status: "closed",
  staffStatus: "planta",
  workedHours: 192,
  excessHours: 32,
  holidayHours: 24,
  tripHours: 12,
  trips: [["02/01", "Santa Fe → San Lorenzo", 12]],
  taken: [["10/01", "Móvil 11", 24]],
  takenHours: 24,
  netHours: 44,
};
const text = JSON.stringify({
  format: PERIOD_IMPORT_FORMAT,
  year: 2026,
  month: 1,
  source: "Enero 2026 - cierre",
  rows: [
    {
      dni: "34147551",
      name: "Fernando Batres",
      generatedMinutes: 4080,
      externalTakenMinutes: 1440,
      detail,
    },
    { dni: null, name: "Estefanía Roberi", generatedMinutes: 600, externalTakenMinutes: 0, detail },
  ],
});
const staff = [
  {
    id: "s-1",
    dni: "34147551",
    name: "BATRES FERNANDO",
    isActive: true,
  },
];

describe("compensatory monthly period import", () => {
  it("asks for a monthly JSON file and explains what registering does", () => {
    const html = renderToStaticMarkup(
      <CompensatoryPeriodImportPanel staff={staff} currentYear={2026} />,
    );
    expect(html).toContain("Archivo mensual (JSON)");
    expect(html).toContain("un período por agente");
  });

  it("previews each row with its match, hours, detail and status before registering", () => {
    const html = renderToStaticMarkup(
      <CompensatoryPeriodImportPanel staff={staff} currentYear={2026} initialText={text} />,
    );
    expect(html).toContain("Enero 2026");
    expect(html).toContain("Enero 2026 - cierre");
    expect(html).toContain("BATRES FERNANDO");
    expect(html).toContain("68 h");
    expect(html).toContain("44 h");
    expect(html).toContain("Lista para registrar");
    expect(html).toContain("Sin DNI en el archivo: elegí el agente.");
    expect(html).toContain("Compensatorios tomados: 10/01 Móvil 11 24 h (total 24 h)");
    expect(html).toContain("Registrar seleccionados (1)");
  });

  it("offers to reconcile each net and shows the reconciliation before registering", () => {
    const plain = renderToStaticMarkup(
      <CompensatoryPeriodImportPanel staff={staff} currentYear={2026} initialText={text} />,
    );
    expect(plain).toContain('aria-label="Conciliar neto de Fernando Batres"');

    const html = renderToStaticMarkup(
      <CompensatoryPeriodImportPanel
        staff={staff}
        currentYear={2026}
        initialText={text}
        initialAdjustments={{ 0: { net: "40", reason: "Viaje duplicado" } }}
      />,
    );
    expect(html).toContain("Neto conciliado (h)");
    expect(html).toContain("Motivo de la conciliación");
    expect(html).toContain("Conciliación −4 h");
    expect(html).toContain("<s");
    expect(html).toContain("40 h");
    expect(html).toContain("Conciliación −4 h: Viaje duplicado");
    expect(html).toContain("Registrar seleccionados (1)");
  });

  it("shows a file error instead of a preview", () => {
    const html = renderToStaticMarkup(
      <CompensatoryPeriodImportPanel staff={staff} currentYear={2026} initialText="{" />,
    );
    expect(html).toContain("El archivo no es un JSON válido.");
    expect(html).not.toContain("Registrar seleccionados");
  });
});
