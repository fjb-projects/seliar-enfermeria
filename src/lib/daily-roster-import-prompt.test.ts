import { describe, expect, it } from "vitest";
import { buildImportPrompt } from "./daily-roster-import-prompt";
import { readRosterImport } from "./daily-roster-import";

const prompt = buildImportPrompt({ date: "2026-12-22", units: ["Móvil 2", "Móvil 15"] });

describe("roster import prompt", () => {
  it("asks for the row of the open date and names the units of the catalog", () => {
    expect(prompt).toContain("Transcribe solo la fila del martes 22/12/2026");
    expect(prompt).toContain('"Móvil 2", "Móvil 15" o "Flotantes"');
  });

  it("explains the sheet: schedules, several people in a unit, leave and split shifts", () => {
    for (const rule of [
      '"8 a 8hs": entrada 08:00 y salida 08:00 del día siguiente',
      '"6 hs/14hs a 22hs" es un turno partido',
      '"C/" significa "con"',
      'separadas por "-"',
      '(tipo "lao", sin horario)',
      '"Pérez20hs"',
      "No inventes nada",
      '"Vidal (titular) Molina" o "Vidal (EFA) Molina": Molina cubre la guardia y Vidal solo figura',
      "Figura como (titular); la guardia la cubre la persona que sigue. Quitá esta fila si no trabajó.",
    ])
      expect(prompt).toContain(rule);
  });

  it("shows an example answer the app itself can read", () => {
    const example = /```json\n([\s\S]*?)```/.exec(prompt)?.[1] ?? "";
    const result = readRosterImport(example, {
      staff: [],
      units: ["Móvil 2", "Móvil 15"],
      newKey: () => "k",
    });
    expect(result.ok && result.day).toBe(22);
    expect(
      result.ok &&
        result.rows.map((row) => [row.draft.unit, row.draft.kind, row.draft.start, row.draft.end]),
    ).toEqual([
      ["Móvil 15", "guard", "06:00", "14:00"],
      ["Móvil 15", "guard", "14:00", "22:00"],
      ["Móvil 2", "leave", "", ""],
      ["Móvil 2", "guard", "08:00", "08:00"],
    ]);
  });
});
