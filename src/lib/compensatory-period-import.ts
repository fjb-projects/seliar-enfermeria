/**
 * Monthly period import: one period per agent and month, recorded through the existing
 * `recordCompensatoryPeriod` operation. The breakdown travels as JSON in the period reason.
 */

export const PERIOD_IMPORT_FORMAT = "seliar.compensatory-monthly-import/v1";
export const PERIOD_DETAIL_KIND = "seliar.monthly-detail/v1";
const MAX_REASON_LENGTH = 1000;

/** [date as dd/mm, place or route, hours] */
export type PeriodDetailItem = [string, string, number];

export type PeriodDetail = {
  kind: typeof PERIOD_DETAIL_KIND;
  period: string;
  status: "closed" | "provisional";
  staffStatus?: "planta" | "reemplazante";
  workedHours: number;
  excessHours: number;
  holidayHours: number;
  tripHours: number;
  trips: PeriodDetailItem[];
  taken: PeriodDetailItem[];
  takenHours: number;
  netHours: number;
  note?: string;
};

export type PeriodImportRow = {
  dni: string | null;
  name: string;
  generatedMinutes: number;
  externalTakenMinutes: number;
  detail: unknown;
};

export type PeriodImportFile = {
  year: number;
  month: number;
  source?: string;
  rows: PeriodImportRow[];
};

export type PeriodImportStaff = { id: string; dni: string; name: string; isActive: boolean };

export type PlannedPeriodRow = {
  index: number;
  name: string;
  dni: string | null;
  staffId: string | null;
  staffName: string | null;
  assigned: boolean;
  generatedMinutes: number;
  externalTakenMinutes: number;
  netMinutes: number;
  capped: boolean;
  reason: string;
  detail: PeriodDetail | null;
  issues: string[];
  status: "ready" | "blocked";
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isMinutes = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const digits = (value: string) => value.replace(/\D/g, "");

export function parsePeriodImportFile(
  text: string,
): { ok: true; file: PeriodImportFile } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "El archivo no es un JSON válido." };
  }
  if (!isRecord(data) || data["format"] !== PERIOD_IMPORT_FORMAT)
    return { ok: false, error: `El archivo no tiene el formato ${PERIOD_IMPORT_FORMAT}.` };
  const { year, month, rows: rawRows } = data;
  if (
    !Number.isSafeInteger(year) ||
    !Number.isSafeInteger(month) ||
    (month as number) < 1 ||
    (month as number) > 12
  )
    return { ok: false, error: "El archivo debe indicar un año y un mes entre 1 y 12." };
  if (!Array.isArray(rawRows) || rawRows.length === 0)
    return { ok: false, error: "El archivo no tiene filas para importar." };
  const rows: PeriodImportRow[] = [];
  for (const [index, raw] of rawRows.entries()) {
    const { name, dni, generatedMinutes, externalTakenMinutes, detail } = isRecord(raw) ? raw : {};
    if (
      typeof name !== "string" ||
      !name.trim() ||
      !(dni === null || typeof dni === "string") ||
      !isMinutes(generatedMinutes) ||
      !isMinutes(externalTakenMinutes)
    )
      return {
        ok: false,
        error: `La fila ${index + 1} necesita nombre, DNI (o null) y minutos enteros no negativos.`,
      };
    rows.push({ dni, name: name.trim(), generatedMinutes, externalTakenMinutes, detail });
  }
  return {
    ok: true,
    file: {
      year: year as number,
      month: month as number,
      ...(typeof data["source"] === "string" ? { source: data["source"] } : {}),
      rows,
    },
  };
}

export function planPeriodImport(
  file: PeriodImportFile,
  staff: PeriodImportStaff[],
  options: { currentYear: number; assignments?: Record<number, string> },
): { fileIssues: string[]; rows: PlannedPeriodRow[] } {
  const fileIssues =
    file.year === options.currentYear
      ? []
      : [`Solo se pueden registrar períodos mensuales del año en curso (${options.currentYear}).`];
  const byDni = new Map(staff.map((person) => [digits(person.dni), person]));
  const byId = new Map(staff.map((person) => [person.id, person]));

  const rows = file.rows.map((row, index): PlannedPeriodRow => {
    const assignedId = options.assignments?.[index];
    const fileDni = row.dni ? digits(row.dni) : "";
    const person = assignedId ? byId.get(assignedId) : fileDni ? byDni.get(fileDni) : undefined;
    const issues: string[] = [];
    if (!person)
      issues.push(
        fileDni
          ? "DNI no registrado: dalo de alta o elegí el agente."
          : "Sin DNI en el archivo: elegí el agente.",
      );
    else if (!person.isActive) issues.push("Agente inactivo.");
    const externalTakenMinutes = Math.min(row.externalTakenMinutes, row.generatedMinutes);
    const reason = JSON.stringify(row.detail ?? {});
    if (reason.length > MAX_REASON_LENGTH)
      issues.push(`El detalle supera los ${MAX_REASON_LENGTH} caracteres.`);
    return {
      index,
      name: row.name,
      dni: row.dni,
      staffId: person?.id ?? null,
      staffName: person?.name ?? null,
      assigned: Boolean(assignedId && person),
      generatedMinutes: row.generatedMinutes,
      externalTakenMinutes,
      netMinutes: row.generatedMinutes - externalTakenMinutes,
      capped: externalTakenMinutes !== row.externalTakenMinutes,
      reason,
      detail: parsePeriodDetail(reason),
      issues,
      status: "ready",
    };
  });

  const seen = new Map<string, number>();
  for (const row of rows) if (row.staffId) seen.set(row.staffId, (seen.get(row.staffId) ?? 0) + 1);
  for (const row of rows) {
    if (row.staffId && (seen.get(row.staffId) ?? 0) > 1)
      row.issues.push("Agente repetido en el archivo.");
    row.status = fileIssues.length || row.issues.length ? "blocked" : "ready";
  }
  return { fileIssues, rows };
}

export function buildPeriodPayload(
  row: PlannedPeriodRow,
  year: number,
  month: number,
  operationId: string,
) {
  if (!row.staffId) throw new Error("La fila no tiene agente asignado.");
  return {
    operationId,
    staffId: row.staffId,
    year,
    month,
    generatedMinutes: row.generatedMinutes,
    externalTakenMinutes: row.externalTakenMinutes,
    annualNetMinutes: null,
    reason: row.reason,
  };
}

const isItem = (value: unknown): value is PeriodDetailItem =>
  Array.isArray(value) &&
  value.length === 3 &&
  typeof value[0] === "string" &&
  typeof value[1] === "string" &&
  typeof value[2] === "number";

/** Returns the imported breakdown stored in a period or ledger reason, or null for free text. */
export function parsePeriodDetail(reason: string): PeriodDetail | null {
  if (!reason.trimStart().startsWith("{")) return null;
  let data: unknown;
  try {
    data = JSON.parse(reason);
  } catch {
    return null;
  }
  if (
    !isRecord(data) ||
    data["kind"] !== PERIOD_DETAIL_KIND ||
    typeof data["period"] !== "string" ||
    (data["status"] !== "closed" && data["status"] !== "provisional") ||
    !["workedHours", "excessHours", "holidayHours", "tripHours", "takenHours", "netHours"].every(
      (key) => typeof data[key] === "number",
    ) ||
    !Array.isArray(data["trips"]) ||
    !data["trips"].every(isItem) ||
    !Array.isArray(data["taken"]) ||
    !data["taken"].every(isItem)
  )
    return null;
  return data as PeriodDetail;
}

export function formatDetailHours(hours: number): string {
  const total = Math.round(hours * 60);
  const whole = Math.trunc(total / 60);
  const minutes = Math.abs(total % 60);
  return minutes ? `${whole} h ${minutes} min` : `${whole} h`;
}

const items = (list: PeriodDetailItem[]) =>
  list.map(([date, place, hours]) => `${date} ${place} ${formatDetailHours(hours)}`).join("; ");

/** Readable lines for an imported monthly breakdown. */
export function describePeriodDetail(detail: PeriodDetail): string[] {
  const lines = [
    `Trabajadas ${formatDetailHours(detail.workedHours)} · Excedente ${formatDetailHours(detail.excessHours)} · ` +
      `Feriado ${formatDetailHours(detail.holidayHours)} · Viajes ${formatDetailHours(detail.tripHours)}`,
    `Viajes: ${detail.trips.length ? items(detail.trips) : "ninguno"}`,
    `Compensatorios tomados: ${
      detail.taken.length
        ? `${items(detail.taken)} (total ${formatDetailHours(detail.takenHours)})`
        : "ninguno"
    }`,
    [
      `Neto ${formatDetailHours(detail.netHours)}`,
      detail.status === "closed" ? "Cierre" : "Provisorio",
      ...(detail.staffStatus ? [detail.staffStatus === "planta" ? "Planta" : "Reemplazante"] : []),
    ].join(" · "),
  ];
  if (detail.note) lines.push(`Nota: ${detail.note}`);
  return lines;
}

export type PeriodRowResult = { ok: boolean; message: string };

/** Records ready rows one at a time; a rejected row does not stop the rest. */
export async function registerPeriodRows(
  rows: PlannedPeriodRow[],
  options: {
    year: number;
    month: number;
    record: (payload: ReturnType<typeof buildPeriodPayload>) => Promise<unknown>;
    operationIdFor: (row: PlannedPeriodRow) => string;
    onResult?: (index: number, result: PeriodRowResult) => void;
  },
): Promise<Record<number, PeriodRowResult>> {
  const results: Record<number, PeriodRowResult> = {};
  for (const row of rows) {
    let result: PeriodRowResult;
    try {
      await options.record(
        buildPeriodPayload(row, options.year, options.month, options.operationIdFor(row)),
      );
      result = { ok: true, message: "Registrado" };
    } catch (cause) {
      result = {
        ok: false,
        message:
          cause instanceof Error
            ? cause.message
            : "No se pudo confirmar el registro; podés reintentar.",
      };
    }
    results[row.index] = result;
    options.onResult?.(row.index, result);
  }
  return results;
}
