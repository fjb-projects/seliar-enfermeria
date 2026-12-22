import { isAbsence, shiftMinutes, type RosterDraft } from "./daily-roster-draft";
import type { RosterEntry, RosterStaff } from "./daily-roster.server";

/** Version of the JSON the AI chat is asked to return. */
export const IMPORT_FORMAT = "parte-diario/1";

/** Unit of the floating agents, outside the EFA catalog. */
export const FLOATING_UNIT = "Flotantes";

const kinds: Record<string, RosterEntry["kind"]> = {
  guardia: "guard",
  flotante: "floating",
  lao: "leave",
  compensatorio: "compensatory",
};

/** One row read from the AI answer, with what the sheet said next to the editor row it becomes. */
export type ImportRow = {
  /** The name as the sheet writes it. */
  written: string;
  /** The whole cell the row comes from. */
  text: string;
  /** What the AI could not read or was unsure about. */
  doubt: string;
  /** Active agents the written name fits; the agent is set only when there is exactly one. */
  candidates: string[];
  /** False when the unit is not in the EFA catalog. */
  unitKnown: boolean;
  draft: RosterDraft;
};

export type ImportResult =
  { ok: true; day: number | null; rows: ImportRow[] } | { ok: false; error: string };

/** Lower case, without accents or signs, split in words: "Peña H." gives ["pena", "h"]. */
function words(value: string): string[] {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/**
 * Active agents whose name holds every written word, and an initial for every single letter:
 * "Benitez A" fits "BENITEZ ANA MARIA". A shortened word ("Vir") is tried only when no name holds
 * the words as written.
 */
export function matchStaff(written: string, staff: RosterStaff[]): string[] {
  const parts = words(written);
  const full = parts.filter((part) => part.length > 1);
  const initials = parts.filter((part) => part.length === 1);
  if (!full.length) return [];
  const fits = (name: string[], same: (word: string, token: string) => boolean) => {
    const left = [...name];
    for (const word of full) {
      const at = left.findIndex((token) => same(word, token));
      if (at < 0) return false;
      left.splice(at, 1);
    }
    return initials.every((letter) => {
      const at = left.findIndex((token) => token.startsWith(letter));
      if (at < 0) return false;
      left.splice(at, 1);
      return true;
    });
  };
  const active = staff.filter((item) => item.isActive);
  for (const same of [
    (word: string, token: string) => word === token,
    (word: string, token: string) => word.length >= 3 && token.startsWith(word),
  ]) {
    const found = active.filter((item) => fits(words(item.name), same)).map((item) => item.id);
    if (found.length) return found;
  }
  return [];
}

/** The catalog name for what the sheet writes: "Móvil 9- Arroyo Leyes" and "M9" give "Móvil 9". */
function matchUnit(written: string, units: string[]): { unit: string; known: boolean } {
  const parts = words(written);
  if (!parts.length) return { unit: "", known: true };
  if (parts.some((part) => part.startsWith("flotant"))) return { unit: FLOATING_UNIT, known: true };
  const joined = parts.join(" ");
  const number = /^(?:movil |m ?)(\d+)\b/.exec(joined)?.[1];
  const found = units.find((unit) => {
    const name = words(unit).join(" ");
    return (
      name === joined || (number !== undefined && /\d+/.exec(name)?.[0] === String(Number(number)))
    );
  });
  return found ? { unit: found, known: true } : { unit: written.trim().slice(0, 40), known: false };
}

/** "8:00" and "8" give "08:00"; anything else gives "". */
function time(value: unknown): string {
  const match =
    typeof value === "string" ? /^\s*(\d{1,2})(?::(\d{2}))?\s*(?:h|hs)?\s*$/i.exec(value) : null;
  if (!match) return "";
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  if (hours > 23 || minutes > 59) return "";
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** The JSON inside a chat answer: a code fence, or from the first brace to the last one. */
function extractJson(text: string): string | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)?.[1];
  const source = (fenced ?? text).replace(/^\uFEFF/, "");
  const start = source.indexOf("{");
  if (start < 0) return null;
  // Without a closing brace the rest is passed on, so it fails as an incomplete JSON.
  const end = source.lastIndexOf("}");
  return source.slice(start, end > start ? end + 1 : undefined);
}

/** One row as the AI writes it; every field is checked before use. */
type ImportFila = {
  movil?: unknown;
  agente?: unknown;
  tipo?: unknown;
  entrada?: unknown;
  salida?: unknown;
  texto?: unknown;
  duda?: unknown;
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function readRosterImport(
  answer: string,
  context: { staff: RosterStaff[]; units: string[]; newKey: () => string },
): ImportResult {
  const json = extractJson(answer);
  if (json === null)
    return {
      ok: false,
      error: "No se encontró un JSON. Pegá la respuesta completa de la IA o subí el archivo .json.",
    };
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return {
      ok: false,
      error: "El JSON está incompleto o mal formado. Pedile a la IA que lo vuelva a generar.",
    };
  }
  const body = (data ?? {}) as { dia?: unknown; filas?: unknown };
  if (!Array.isArray(body.filas)) return { ok: false, error: 'Falta la lista "filas".' };
  if (!body.filas.length) return { ok: false, error: 'La lista "filas" está vacía.' };
  const day =
    Number.isInteger(body.dia) && (body.dia as number) >= 1 && (body.dia as number) <= 31
      ? (body.dia as number)
      : null;

  const rows: ImportRow[] = [];
  for (const [index, item] of body.filas.entries()) {
    const fail = (message: string) => ({
      ok: false as const,
      error: `Fila ${index + 1}: ${message}`,
    });
    const fila = (item ?? {}) as ImportFila;
    const written = text(fila.agente);
    if (!written) return fail('falta "agente".');
    let kind = kinds[text(fila.tipo).toLowerCase()];
    if (!kind) return fail('"tipo" tiene que ser guardia, flotante, lao o compensatorio.');
    const matched = matchUnit(text(fila.movil), context.units);
    let unit = matched.unit;
    if (unit === FLOATING_UNIT && kind === "guard") kind = "floating";
    if (kind === "floating" && !unit) unit = FLOATING_UNIT;
    const absent = isAbsence(kind);
    const candidates = matchStaff(written, context.staff);
    rows.push({
      written,
      text: text(fila.texto),
      doubt: text(fila.duda),
      candidates,
      unitKnown: matched.known,
      draft: {
        key: context.newKey(),
        staffId: candidates.length === 1 ? candidates[0]! : "",
        kind,
        unit,
        start: absent ? "" : time(fila.entrada),
        end: absent ? "" : time(fila.salida),
        endsNextDay: false,
        note: "",
      },
    });
  }
  return { ok: true, day, rows };
}

/** What to check in each row, in the order the review shows it. */
export function importIssues(rows: ImportRow[]): string[][] {
  const count = new Map<string, number>();
  for (const { draft } of rows)
    if (draft.staffId) count.set(draft.staffId, (count.get(draft.staffId) ?? 0) + 1);
  return rows.map(({ draft, doubt, candidates, unitKnown }) => {
    const issues = doubt ? [doubt] : [];
    if (!draft.staffId)
      issues.push(
        candidates.length > 1
          ? "Hay más de un agente con ese nombre: elegí cuál."
          : "No se encontró el agente: elegilo de la lista.",
      );
    if (!isAbsence(draft.kind)) {
      if (!draft.unit) issues.push("Falta el móvil.");
      else if (!unitKnown) issues.push("El móvil no está en el catálogo de Coordinación EFA.");
      if (!shiftMinutes(draft)) issues.push("Falta el horario.");
    }
    if ((count.get(draft.staffId) ?? 0) > 1) issues.push("El agente está en más de una fila.");
    return issues;
  });
}
