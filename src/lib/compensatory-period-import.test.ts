import { describe, expect, it } from "vitest";
import {
  PERIOD_DETAIL_KIND,
  PERIOD_IMPORT_FORMAT,
  buildPeriodPayload,
  describePeriodDetail,
  parsePeriodDetail,
  parsePeriodImportFile,
  planPeriodImport,
  registerPeriodRows,
  type PeriodDetail,
} from "./compensatory-period-import";

const detail: PeriodDetail = {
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

function file(rows: unknown[], extra: Record<string, unknown> = {}) {
  return JSON.stringify({ format: PERIOD_IMPORT_FORMAT, year: 2026, month: 1, rows, ...extra });
}

const row = (overrides: Record<string, unknown> = {}) => ({
  dni: "34147551",
  name: "Fernando Batres",
  generatedMinutes: 68 * 60,
  externalTakenMinutes: 24 * 60,
  detail,
  ...overrides,
});

const staff = [
  { id: "s-1", dni: "34147551", name: "BATRES FERNANDO", isActive: true },
  { id: "s-2", dni: "25910238", name: "CARPIO MARCELO", isActive: false },
];

describe("parsePeriodImportFile", () => {
  it("reads a monthly file with its rows", () => {
    const parsed = parsePeriodImportFile(file([row()]));
    expect(parsed).toMatchObject({
      ok: true,
      file: { year: 2026, month: 1, rows: [{ name: "Fernando Batres" }] },
    });
  });

  it("rejects text that is not JSON, another format, or a month outside 1-12", () => {
    expect(parsePeriodImportFile("{")).toEqual({
      ok: false,
      error: "El archivo no es un JSON válido.",
    });
    expect(parsePeriodImportFile(file([row()], { format: "otro" }))).toEqual({
      ok: false,
      error: `El archivo no tiene el formato ${PERIOD_IMPORT_FORMAT}.`,
    });
    expect(parsePeriodImportFile(file([row()], { month: 13 }))).toEqual({
      ok: false,
      error: "El archivo debe indicar un año y un mes entre 1 y 12.",
    });
    expect(parsePeriodImportFile(file([]))).toEqual({
      ok: false,
      error: "El archivo no tiene filas para importar.",
    });
  });
});

describe("planPeriodImport", () => {
  const plan = (rows: unknown[], overrides = {}, year = 2026) => {
    const parsed = parsePeriodImportFile(file(rows));
    if (!parsed.ok) throw new Error(parsed.error);
    return planPeriodImport(parsed.file, staff, { currentYear: year, assignments: overrides });
  };

  it("matches the agent by DNI and keeps generated, taken, net and the detail as reason", () => {
    const [ready] = plan([row({ dni: "34.147.551" })]).rows;
    expect(ready).toMatchObject({
      status: "ready",
      staffId: "s-1",
      staffName: "BATRES FERNANDO",
      generatedMinutes: 4080,
      externalTakenMinutes: 1440,
      netMinutes: 2640,
      issues: [],
    });
    expect(JSON.parse(ready!.reason)).toEqual(detail);
  });

  it("caps taken hours at generated hours so the month never goes below zero", () => {
    const [capped] = plan([row({ generatedMinutes: 600, externalTakenMinutes: 1440 })]).rows;
    expect(capped).toMatchObject({
      externalTakenMinutes: 600,
      netMinutes: 0,
      capped: true,
      status: "ready",
    });
  });

  it("blocks rows without DNI, with an unknown or repeated DNI, or for an inactive agent", () => {
    const rows = plan([
      row({ dni: null, name: "Estefanía Roberi" }),
      row({ dni: "11111111", name: "Sin alta" }),
      row({ dni: "25910238", name: "Marcelo Carpio" }),
      row(),
      row(),
    ]).rows;
    expect(rows.map((item) => [item.status, item.issues])).toEqual([
      ["blocked", ["Sin DNI en el archivo: elegí el agente."]],
      ["blocked", ["DNI no registrado: dalo de alta o elegí el agente."]],
      ["blocked", ["Agente inactivo."]],
      ["blocked", ["Agente repetido en el archivo."]],
      ["blocked", ["Agente repetido en el archivo."]],
    ]);
  });

  it("lets coordination pick the agent for a row without DNI", () => {
    const [assigned] = plan([row({ dni: null, name: "Fernando Batres" })], { 0: "s-1" }).rows;
    expect(assigned).toMatchObject({ status: "ready", staffId: "s-1", assigned: true });
  });

  it("accepts a file for the previous year", () => {
    const result = plan([row()], {}, 2027);
    expect(result.fileIssues).toEqual([]);
    expect(result.rows[0]?.status).toBe("ready");
  });

  it("blocks the whole file when it is older than the previous year", () => {
    const result = plan([row()], {}, 2028);
    expect(result.fileIssues).toEqual([
      "Solo se pueden registrar períodos mensuales de 2028 o 2027.",
    ]);
    expect(result.rows[0]?.status).toBe("blocked");
  });

  it("blocks a detail longer than 1000 characters", () => {
    const [long] = plan([row({ detail: { ...detail, note: "x".repeat(1000) } })]).rows;
    expect(long?.issues).toContain("El detalle supera los 1000 caracteres.");
  });

  it("applies a reconciled net with its reason, keeping the taken hours and recording it in the detail", () => {
    const parsed = parsePeriodImportFile(file([row()]));
    if (!parsed.ok) throw new Error(parsed.error);
    const [adjusted] = planPeriodImport(parsed.file, staff, {
      currentYear: 2026,
      adjustments: { 0: { netMinutes: 40 * 60, reason: "Viaje duplicado" } },
    }).rows;
    expect(adjusted).toMatchObject({
      status: "ready",
      generatedMinutes: 64 * 60,
      externalTakenMinutes: 1440,
      netMinutes: 2400,
      originalNetMinutes: 2640,
      adjustmentMinutes: -240,
    });
    expect(JSON.parse(adjusted!.reason)).toEqual({
      ...detail,
      netHours: 40,
      adjustment: { hours: -4, reason: "Viaje duplicado" },
    });
    expect(describePeriodDetail(adjusted!.detail!)).toContain("Conciliación −4 h: Viaje duplicado");
    expect(buildPeriodPayload(adjusted!, 2026, 1, "op-1")).toMatchObject({
      generatedMinutes: 3840,
      externalTakenMinutes: 1440,
    });
  });

  it("blocks a reconciliation without reason or with an invalid net", () => {
    const parsed = parsePeriodImportFile(file([row(), row({ dni: null, name: "Otro" })]));
    if (!parsed.ok) throw new Error(parsed.error);
    const rows = planPeriodImport(parsed.file, staff, {
      currentYear: 2026,
      assignments: { 1: "s-1" },
      adjustments: {
        0: { netMinutes: 30 * 60, reason: "  " },
        1: { netMinutes: null, reason: "Error de planilla" },
      },
    }).rows;
    expect(rows[0]?.issues).toContain("Indicá el motivo de la conciliación.");
    expect(rows[1]?.issues).toContain("Indicá el neto conciliado en horas (0 o más).");
    expect(rows.every((item) => item.status === "blocked")).toBe(true);
  });

  it("ignores a reconciliation that leaves the net unchanged", () => {
    const parsed = parsePeriodImportFile(file([row()]));
    if (!parsed.ok) throw new Error(parsed.error);
    const [same] = planPeriodImport(parsed.file, staff, {
      currentYear: 2026,
      adjustments: { 0: { netMinutes: 2640, reason: "" } },
    }).rows;
    expect(same).toMatchObject({ status: "ready", adjustmentMinutes: 0, generatedMinutes: 4080 });
    expect(JSON.parse(same!.reason)).toEqual(detail);
  });

  it("builds the payload for the existing period operation", () => {
    const [ready] = plan([row()]).rows;
    expect(buildPeriodPayload(ready!, 2026, 1, "op-1")).toEqual({
      operationId: "op-1",
      staffId: "s-1",
      year: 2026,
      month: 1,
      generatedMinutes: 4080,
      externalTakenMinutes: 1440,
      annualNetMinutes: null,
      reason: ready!.reason,
    });
  });
});

describe("period detail", () => {
  it("reads an imported detail back from the reason and ignores free text", () => {
    expect(parsePeriodDetail(JSON.stringify(detail))).toEqual(detail);
    expect(parsePeriodDetail("Registro mensual")).toBeNull();
    expect(parsePeriodDetail('{"kind":"otro"}')).toBeNull();
  });

  it("describes worked hours, trips and taken compensatorios with their dates", () => {
    expect(
      describePeriodDetail({
        ...detail,
        status: "provisional",
        staffStatus: "reemplazante",
        holidayHours: 3.3,
      }),
    ).toEqual([
      "Trabajadas 192 h · Excedente 32 h · Feriado 3 h 18 min · Viajes 12 h",
      "Viajes: 02/01 Santa Fe → San Lorenzo 12 h",
      "Compensatorios tomados: 10/01 Móvil 11 24 h (total 24 h)",
      "Neto 44 h · Provisorio · Reemplazante",
    ]);
  });

  it("says when there were no trips or taken compensatorios", () => {
    expect(
      describePeriodDetail({ ...detail, trips: [], taken: [], takenHours: 0, note: "Ver Ascona" }),
    ).toEqual([
      "Trabajadas 192 h · Excedente 32 h · Feriado 24 h · Viajes 12 h",
      "Viajes: ninguno",
      "Compensatorios tomados: ninguno",
      "Neto 44 h · Cierre · Planta",
      "Nota: Ver Ascona",
    ]);
  });
});

describe("registerPeriodRows", () => {
  const plan = () => {
    const parsed = parsePeriodImportFile(file([row(), row({ dni: "99999999", name: "Otro" })]));
    if (!parsed.ok) throw new Error(parsed.error);
    const people = [...staff, { id: "s-3", dni: "99999999", name: "OTRO", isActive: true }];
    return planPeriodImport(parsed.file, people, { currentYear: 2026 }).rows;
  };

  it("records the rows one after another and keeps going after a rejected row", async () => {
    const calls: string[] = [];
    const seen: number[] = [];
    const results = await registerPeriodRows(plan(), {
      year: 2026,
      month: 1,
      operationIdFor: (item) => `op-${item.index}`,
      record: async (payload) => {
        calls.push(`${payload.staffId}:${payload.operationId}`);
        if (payload.staffId === "s-1")
          throw new Error("Ya existe un período para ese agente y fecha.");
      },
      onResult: (index) => seen.push(index),
    });
    expect(calls).toEqual(["s-1:op-0", "s-3:op-1"]);
    expect(seen).toEqual([0, 1]);
    expect(results).toEqual({
      0: { ok: false, message: "Ya existe un período para ese agente y fecha." },
      1: { ok: true, message: "Registrado" },
    });
  });
});
