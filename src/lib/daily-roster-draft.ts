import type { RosterNotice } from "./daily-roster-notices";
import type { RosterEntry, RosterStaff, TripPlace } from "./daily-roster.server";
import { addOperationalDays } from "./efa-staffing-plan.date";

/** One editable row, with the values as the form controls hold them. */
export type RosterDraft = {
  key: string;
  staffId: string;
  kind: RosterEntry["kind"];
  unit: string;
  start: string;
  end: string;
  /** Only matters when the exit time is later than the entry time, as in 07:00 to 08:00. */
  endsNextDay: boolean;
  note: string;
};

export const entryKindLabels: Record<RosterEntry["kind"], string> = {
  guard: "Guardia",
  floating: "Flotante",
  leave: "LAO",
  compensatory: "Compensatorio",
};

export const isAbsence = (kind: RosterEntry["kind"]) => kind === "leave" || kind === "compensatory";

const DAY = 1440;
const minutesOf = (time: string) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

export function formatTime(minute: number): string {
  const time = minute % DAY;
  return `${String(Math.floor(time / 60)).padStart(2, "0")}:${String(time % 60).padStart(2, "0")}`;
}

export function formatHours(minutes: number): string {
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
}

export function formatShift(start: number, end: number): string {
  return `${formatTime(start)} a ${formatTime(end)}${end > DAY ? " del día siguiente" : ""}`;
}

export const formatDay = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** Minutes from the start of the date to the end of its last guard; without one, the whole day. */
function rosterEndMinute(entries: Pick<RosterEntry, "endMinute">[]): number {
  const ends = entries.flatMap((entry) => (entry.endMinute === null ? [] : [entry.endMinute]));
  return ends.length ? Math.max(...ends) : DAY;
}

/** The moment from which the date can be confirmed, in Argentina time (UTC-3, no DST). */
export const rosterEndsAt = (date: string, entries: Pick<RosterEntry, "endMinute">[]) =>
  Date.parse(`${date}T00:00:00.000-03:00`) + rosterEndMinute(entries) * 60_000;

/** That same moment, as it is written on screen. */
export function describeRosterEnd(date: string, entries: Pick<RosterEntry, "endMinute">[]) {
  const minutes = rosterEndMinute(entries);
  const day = addOperationalDays(date, Math.floor(minutes / DAY));
  return `${formatDay(day)} a las ${formatTime(minutes % DAY)}`;
}

/** The day of the roster starts at 06:00 or 07:00: an earlier time is the following night. */
const EARLIEST_START = 6 * 60;

export function shiftMinutes(
  draft: Pick<RosterDraft, "start" | "end" | "endsNextDay">,
): [number, number] | null {
  const start = minutesOf(draft.start);
  let end = minutesOf(draft.end);
  if (start === null || end === null) return null;
  const from = start < EARLIEST_START ? start + DAY : start;
  while (end <= from) end += DAY;
  return [from, draft.endsNextDay && end < DAY ? end + DAY : end];
}

/** Whether the exit could be on the same day or on the next one, so the form has to ask. */
export function canEndNextDay(draft: Pick<RosterDraft, "start" | "end">): boolean {
  const shift = shiftMinutes({ ...draft, endsNextDay: false });
  return shift !== null && shift[0] < DAY && shift[1] < DAY;
}

/** Optional schedule of a trip or event; null when there is a return without a departure. */
export function activityMinutes(draft: Pick<RosterDraft, "start" | "end" | "endsNextDay">) {
  if (!draft.start) return draft.end ? null : { startMinute: null, endMinute: null };
  const shift = shiftMinutes({ ...draft, end: draft.end || draft.start });
  return shift && { startMinute: shift[0], endMinute: draft.end ? shift[1] : null };
}

export function draftFromEntry(entry: RosterEntry, key: string): RosterDraft {
  return {
    key,
    staffId: entry.staffId,
    kind: entry.kind,
    unit: entry.unit ?? "",
    start: entry.startMinute === null ? "" : formatTime(entry.startMinute),
    end: entry.endMinute === null ? "" : formatTime(entry.endMinute),
    endsNextDay: entry.endMinute! - entry.startMinute! > DAY,
    note: entry.note ?? "",
  };
}

export function entriesFromDrafts(
  drafts: RosterDraft[],
): { ok: true; entries: RosterEntry[] } | { ok: false; error: string } {
  if (!drafts.length) return { ok: false, error: "Agregá al menos un agente." };
  const entries: RosterEntry[] = [];
  for (const [index, draft] of drafts.entries()) {
    const fail = (message: string) => ({
      ok: false as const,
      error: `Fila ${index + 1}: ${message}`,
    });
    const { staffId, kind } = draft;
    const unit = draft.unit.trim() || null;
    const note = draft.note.trim() || null;
    if (!staffId) return fail("elegí el agente.");
    if (isAbsence(kind)) {
      entries.push({ staffId, kind, unit, startMinute: null, endMinute: null, note });
      continue;
    }
    if (!unit) return fail("indicá el móvil.");
    const minutes = shiftMinutes(draft);
    if (!minutes) return fail("completá la entrada y la salida.");
    entries.push({ staffId, kind, unit, startMinute: minutes[0], endMinute: minutes[1], note });
  }
  return { ok: true, entries };
}

/**
 * Options for the agent picker: active agents plus the ones already in use. The DNI only appears
 * to tell two equal names apart.
 */
export function staffOptions(staff: RosterStaff[], keep: string[] = [], first: string[] = []) {
  const counts = new Map<string, number>();
  for (const { name } of staff) counts.set(name, (counts.get(name) ?? 0) + 1);
  const options = staff
    .filter((item) => item.isActive || keep.includes(item.id))
    .map(({ id, name, dni }) => ({
      id,
      label: counts.get(name) === 1 ? name : `${name} · ${dni}`,
    }));
  // The agents of the day come first: they are the ones a trip or event is usually about.
  const ahead = new Set(first);
  return [
    ...options.filter((item) => ahead.has(item.id)),
    ...options.filter((item) => !ahead.has(item.id)),
  ];
}

const unitOrder = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

/** Móvil 2 before Móvil 15, with or without the accent. */
export const compareUnits = (a: string, b: string) => unitOrder.compare(a.trim(), b.trim());

/**
 * Groups the roster by unit as the paper plan does: M2 before M15, then the floating agents,
 * rows without a unit and absences last.
 */
export function byUnit<T extends { unit: string | null; kind: RosterEntry["kind"] }>(
  items: T[],
): T[] {
  const rank = (item: T) =>
    isAbsence(item.kind) ? 3 : !item.unit?.trim() ? 2 : item.kind === "floating" ? 1 : 0;
  return [...items].sort((a, b) => rank(a) - rank(b) || compareUnits(a.unit ?? "", b.unit ?? ""));
}

/** Agents that work the day and their hours, to compare with the count on paper. */
export function daySummary(items: { kind: RosterEntry["kind"]; minutes: number | null }[]): string {
  const working = items.filter((item) => !isAbsence(item.kind));
  if (!working.length) return "Nadie de guardia";
  const minutes = working.reduce((total, item) => total + (item.minutes ?? 0), 0);
  return `${working.length} ${working.length === 1 ? "agente" : "agentes"} · ${formatHours(minutes)}`;
}

export function describeNotice(notice: RosterNotice, name: (staffId: string) => string): string {
  switch (notice.kind) {
    case "missing_plan":
      return `${formatDay(notice.date)}: falta cargar la planificación.`;
    case "unconfirmed":
      return `${formatDay(notice.date)}: falta confirmar lo trabajado.`;
    case "over_threshold":
      return `${name(notice.staffId)} superó las 160 h del mes por ${formatHours(notice.minutes)}.`;
    case "pending_activity":
      return notice.reason === "hours"
        ? `${formatDay(notice.date)}: faltan las horas del viaje de ${name(notice.staffId)}. Suma 0 h.`
        : `${formatDay(notice.date)}: falta el horario del evento de ${name(notice.staffId)}, que coincide con su guardia. Suma 0 h.`;
    case "compensatory_on_duty":
      return `${formatDay(notice.date)}: ${name(notice.staffId)} está de guardia y tiene un compensatorio aprobado.`;
    case "overlap":
      return `${formatDay(notice.date)}: ${name(notice.staffId)} tiene dos guardias con horarios superpuestos.`;
    case "holiday_hours":
      return `${notice.agents} ${notice.agents === 1 ? "agente suma" : "agentes suman"} ${formatHours(notice.minutes)} por guardias en feriado.`;
  }
}

/** Hours as typed in Spanish: 6, 12,5. */
export function hoursText(minutes: number) {
  return String(Math.round((minutes / 60) * 100) / 100).replace(".", ",");
}

type PlaceDraft = {
  kind: "trip" | "event";
  description: string;
  hours: string;
  suggestedHours: boolean;
};
const placeKey = (place: string) => place.trim().toLocaleLowerCase("es-AR");

/**
 * Sets the place of a trip. A place already used brings the hours of its latest trip, and those
 * suggested hours follow the place while it changes; hours typed by hand are never replaced.
 */
export function withPlace<T extends PlaceDraft>(
  draft: T,
  description: string,
  places: TripPlace[],
): T {
  if (draft.kind !== "trip" || (draft.hours && !draft.suggestedHours))
    return { ...draft, description };
  const known = places.find((place) => placeKey(place.name) === placeKey(description));
  return known
    ? { ...draft, description, hours: hoursText(known.minutes), suggestedHours: true }
    : {
        ...draft,
        description,
        hours: draft.suggestedHours ? "" : draft.hours,
        suggestedHours: false,
      };
}
