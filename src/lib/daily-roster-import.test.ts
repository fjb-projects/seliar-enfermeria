import { describe, expect, it } from "vitest";
import { importIssues, matchStaff, readRosterImport } from "./daily-roster-import";
import type { RosterStaff } from "./daily-roster.server";

const agent = (id: string, name: string, isActive = true): RosterStaff => ({
  id,
  dni: id.padStart(8, "0"),
  name,
  isActive,
  balanceMinutes: 0,
});
const staff = [
  agent("1", "ACOSTA LUCIA BEATRIZ"),
  agent("2", "BENITEZ HUGO"),
  agent("3", "BENITEZ ANA MARIA"),
  agent("4", "PEÑA RAMON"),
  agent("5", "QUIROGA VIRGINIA"),
  agent("6", "SOSA DARIO", false),
];
const units = ["Móvil 2", "Móvil 9", "Móvil 15"];
let seq = 0;
const read = (text: string) => readRosterImport(text, { staff, units, newKey: () => `k${++seq}` });
const answer = (filas: unknown[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ formato: "parte-diario/1", dia: 22, filas, ...extra });

describe("roster import", () => {
  it("reads the answer of a chat, with text and a code fence around the JSON", () => {
    const result = read(
      "Acá está el parte:\n```json\n" +
        answer([
          {
            movil: "Móvil 15",
            agente: "Acosta",
            tipo: "guardia",
            entrada: "06:00",
            salida: "14:00",
            texto: "Acosta/Peña",
            duda: "",
          },
          {
            movil: "Móvil 15",
            agente: "Peña",
            tipo: "guardia",
            entrada: "14:00",
            salida: "22:00",
            texto: "Acosta/Peña",
          },
          {
            movil: "Móvil 2",
            agente: "Quiroga",
            tipo: "lao",
            entrada: "08:00",
            salida: "08:00",
            texto: "Quiroga (lao) Peña",
          },
          {
            movil: "Flotantes",
            agente: "Benitez H",
            tipo: "flotante",
            entrada: "8:00",
            salida: "08:00",
            texto: "Benitez H - Acosta",
          },
        ]) +
        "\n```\nRevisalo antes de cargarlo.",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.day).toBe(22);
    expect(result.rows.map(({ draft }) => draft)).toEqual([
      {
        key: "k1",
        staffId: "1",
        kind: "guard",
        unit: "Móvil 15",
        start: "06:00",
        end: "14:00",
        endsNextDay: false,
        note: "",
      },
      {
        key: "k2",
        staffId: "4",
        kind: "guard",
        unit: "Móvil 15",
        start: "14:00",
        end: "22:00",
        endsNextDay: false,
        note: "",
      },
      {
        key: "k3",
        staffId: "5",
        kind: "leave",
        unit: "Móvil 2",
        start: "",
        end: "",
        endsNextDay: false,
        note: "",
      },
      {
        key: "k4",
        staffId: "2",
        kind: "floating",
        unit: "Flotantes",
        start: "08:00",
        end: "08:00",
        endsNextDay: false,
        note: "",
      },
    ]);
    expect(result.rows[0]).toMatchObject({ written: "Acosta", text: "Acosta/Peña", doubt: "" });
  });

  it("finds the agent by surname, initial or first name, ignoring accents and case", () => {
    expect(matchStaff("Pena", staff)).toEqual(["4"]);
    expect(matchStaff("acosta lucía", staff)).toEqual(["1"]);
    expect(matchStaff("Lucia Acosta", staff)).toEqual(["1"]);
    expect(matchStaff("Benitez A", staff)).toEqual(["3"]);
    expect(matchStaff("Benitez", staff)).toEqual(["2", "3"]);
    expect(matchStaff("Vir Quiroga", staff)).toEqual(["5"]);
    expect(matchStaff("Sosa", staff)).toEqual([]);
    expect(matchStaff("Comuna Monte Vera", staff)).toEqual([]);
  });

  it("leaves the agent to choose when the name is ambiguous or unknown", () => {
    const result = read(
      answer([
        { movil: "Móvil 2", agente: "Benitez", tipo: "guardia", entrada: "08:00", salida: "08:00" },
        { movil: "Móvil 9", agente: "Zapata", tipo: "guardia", entrada: "08:00", salida: "08:00" },
      ]),
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.rows.map((row) => [row.draft.staffId, row.candidates])).toEqual([
      ["", ["2", "3"]],
      ["", []],
    ]);
  });

  it("takes the unit from the catalog, also when the sheet adds a place", () => {
    const result = read(
      answer([
        {
          movil: "Móvil 9- Arroyo Leyes",
          agente: "Acosta",
          tipo: "guardia",
          entrada: "08:00",
          salida: "08:00",
        },
        {
          movil: "Movil Flotante",
          agente: "Peña",
          tipo: "guardia",
          entrada: "08:00",
          salida: "08:00",
        },
        { movil: "M15", agente: "Quiroga", tipo: "guardia", entrada: "06:00", salida: "22:00" },
        {
          movil: "Base Norte",
          agente: "Benitez A",
          tipo: "guardia",
          entrada: "07:00",
          salida: "07:00",
        },
      ]),
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.rows.map(({ draft, unitKnown }) => [draft.unit, draft.kind, unitKnown])).toEqual([
      ["Móvil 9", "guard", true],
      ["Flotantes", "floating", true],
      ["Móvil 15", "guard", true],
      ["Base Norte", "guard", false],
    ]);
  });

  it("explains what is wrong with an answer it cannot read", () => {
    const error = (text: string) => {
      const result = read(text);
      return result.ok ? "" : result.error;
    };
    expect(error("No pude leer la imagen.")).toBe(
      "No se encontró un JSON. Pegá la respuesta completa de la IA o subí el archivo .json.",
    );
    expect(error('{"filas": [}')).toBe(
      "El JSON está incompleto o mal formado. Pedile a la IA que lo vuelva a generar.",
    );
    expect(error('{"dia": 22}')).toBe('Falta la lista "filas".');
    expect(error(answer([]))).toBe('La lista "filas" está vacía.');
    expect(error(answer([{ movil: "Móvil 2", agente: "", tipo: "guardia" }]))).toBe(
      'Fila 1: falta "agente".',
    );
    expect(error(answer([{ movil: "Móvil 2", agente: "Acosta", tipo: "franco" }]))).toBe(
      'Fila 1: "tipo" tiene que ser guardia, flotante, lao o compensatorio.',
    );
  });

  it("lists what to check in each row before passing it to the roster", () => {
    const result = read(
      answer([
        { movil: "Móvil 2", agente: "Benitez", tipo: "guardia", entrada: "08:00", salida: "08:00" },
        {
          movil: "Móvil 9",
          agente: "Acosta",
          tipo: "guardia",
          entrada: "",
          salida: "08:00",
          duda: "No se lee la entrada.",
        },
        {
          movil: "Base Norte",
          agente: "Acosta",
          tipo: "guardia",
          entrada: "08:00",
          salida: "08:00",
        },
        { movil: "", agente: "Quiroga", tipo: "lao" },
      ]),
    );
    if (!result.ok) throw new Error(result.error);
    expect(importIssues(result.rows)).toEqual([
      ["Hay más de un agente con ese nombre: elegí cuál."],
      ["No se lee la entrada.", "Falta el horario.", "El agente está en más de una fila."],
      [
        "El móvil no está en el catálogo de Coordinación EFA.",
        "El agente está en más de una fila.",
      ],
      [],
    ]);
    const unknown = read(
      answer([
        { movil: "Móvil 2", agente: "Zapata", tipo: "guardia", entrada: "08:00", salida: "08:00" },
      ]),
    );
    if (!unknown.ok) throw new Error(unknown.error);
    expect(importIssues(unknown.rows)).toEqual([
      ["No se encontró el agente: elegilo de la lista."],
    ]);
  });
});
