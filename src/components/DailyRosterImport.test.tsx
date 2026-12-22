import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { RosterStaff } from "@/lib/daily-roster.server";
import { readRosterImport } from "@/lib/daily-roster-import";

vi.mock("@/components/ui/dialog", () => {
  const Passthrough = ({ children }: { children: React.ReactNode }) => <>{children}</>;
  return {
    Dialog: Passthrough,
    DialogContent: Passthrough,
    DialogDescription: Passthrough,
    DialogHeader: Passthrough,
    DialogTitle: Passthrough,
    DialogTrigger: Passthrough,
  };
});

import { DailyRosterImport, ImportReview } from "./DailyRosterImport";

const staff: RosterStaff[] = [
  { id: "1", dni: "1", name: "ACOSTA LUCIA", isActive: true, balanceMinutes: 0 },
  { id: "2", dni: "2", name: "BENITEZ HUGO", isActive: true, balanceMinutes: 0 },
  { id: "3", dni: "3", name: "BENITEZ ANA", isActive: true, balanceMinutes: 0 },
];
const units = ["Móvil 2", "Móvil 15"];
const rows = (filas: unknown[]) => {
  const result = readRosterImport(JSON.stringify({ dia: 21, filas }), {
    staff,
    units,
    newKey: () => `k${Math.random()}`,
  });
  if (!result.ok) throw new Error(result.error);
  return result.rows;
};
const review = (props: Partial<Parameters<typeof ImportReview>[0]> = {}) =>
  renderToStaticMarkup(
    <ImportReview
      date="2026-12-22"
      day={22}
      rows={[]}
      staff={staff}
      replacing={0}
      onChange={() => {}}
      onBack={() => {}}
      onApply={() => {}}
      {...props}
    />,
  );

describe("roster import dialog", () => {
  it("gives the instructions to copy and takes the answer pasted or as a file", () => {
    const html = renderToStaticMarkup(
      <DailyRosterImport
        date="2026-12-22"
        staff={staff}
        units={units}
        replacing={0}
        disabled={false}
        newKey={() => "k"}
        onApply={() => {}}
      />,
    );
    expect(html).toContain("Cargar desde imagen");
    expect(html).toContain("Cargar el 22/12 desde la foto del parte");
    expect(html).toContain("1. Pedile a la IA que lea la foto");
    expect(html).toContain("Copiar instrucciones");
    expect(html).toContain("Transcribe solo la fila del martes 22/12/2026");
    expect(html).toContain("2. Traé la respuesta");
    expect(html).toMatch(/<input type="file" accept="\.json,application\/json,text\/plain"/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Revisar<\/button>/);
  });

  it("marks what to check and holds the ok until every row has its agent", () => {
    const html = review({
      day: 21,
      rows: rows([
        {
          movil: "Móvil 15",
          agente: "Benitez",
          tipo: "guardia",
          entrada: "06:00",
          salida: "14:00",
          texto: "Benitez/Acosta",
        },
        {
          movil: "Móvil 15",
          agente: "Acosta",
          tipo: "guardia",
          entrada: "14:00",
          salida: "22:00",
          texto: "Benitez/Acosta",
        },
      ]),
    });
    expect(html).toContain("2 filas · 1 para revisar");
    expect(html).toContain("La respuesta es del día 21 y estás cargando el 22/12.");
    expect(html).toContain("Agente (en la hoja: Benitez)");
    expect(html).toContain("Celda: Benitez/Acosta");
    expect(html).toContain("Hay más de un agente con ese nombre: elegí cuál.");
    expect(html).toContain("Guardia · 06:00 a 14:00");
    expect(html).toContain("Elegí el agente en las filas marcadas.");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Pasar al parte<\/button>/);
  });

  it("says it replaces the rows of the editor when everything is matched", () => {
    const html = review({
      replacing: 3,
      rows: rows([
        { movil: "Móvil 2", agente: "Acosta", tipo: "guardia", entrada: "08:00", salida: "08:00" },
      ]),
    });
    expect(html).toContain("1 fila · todo en orden");
    expect(html).toContain("Reemplaza las 3 filas que hay ahora en el parte.");
    expect(html).not.toContain("La respuesta es del día");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Pasar al parte<\/button>/);
  });
});
