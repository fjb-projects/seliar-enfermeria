import { describe, expect, it } from "vitest";
import {
  activityMinutes,
  byUnit,
  daySummary,
  describeNotice,
  draftFromEntry,
  entriesFromDrafts,
  formatHours,
  formatShift,
  hoursText,
  shiftMinutes,
  staffOptions,
  withPlace,
  type RosterDraft,
} from "./daily-roster-draft";

const draft = (overrides: Partial<RosterDraft> = {}): RosterDraft => ({
  key: "1",
  staffId: "a",
  kind: "guard",
  unit: "M3",
  start: "07:00",
  end: "07:00",
  endsNextDay: false,
  note: "",
  ...overrides,
});

describe("roster draft", () => {
  it("reads an exit at or before the entry as the next day", () => {
    const times = (start: string, end: string) => shiftMinutes({ start, end, endsNextDay: false });
    expect(times("07:00", "07:00")).toEqual([420, 1860]);
    expect(times("20:00", "08:00")).toEqual([1200, 1920]);
    expect(times("06:00", "14:00")).toEqual([360, 840]);
    expect(times("", "14:00")).toBeNull();
  });

  it("reads the schedule of a trip like the one of a guard", () => {
    const times = (start: string, end: string, endsNextDay = false) =>
      activityMinutes({ start, end, endsNextDay });
    expect(times("", "")).toEqual({ startMinute: null, endMinute: null });
    expect(times("22:00", "")).toEqual({ startMinute: 1320, endMinute: null });
    expect(times("02:00", "06:00")).toEqual({ startMinute: 1560, endMinute: 1800 });
    expect(times("02:00", "")).toEqual({ startMinute: 1560, endMinute: null });
    expect(times("08:00", "10:00", true)).toEqual({ startMinute: 480, endMinute: 2040 });
    expect(times("", "10:00")).toBeNull();
  });

  it("converts rows to entries and back without changes", () => {
    const result = entriesFromDrafts([draft({ note: " Entró tarde " })]);
    expect(result).toEqual({
      ok: true,
      entries: [
        {
          staffId: "a",
          kind: "guard",
          unit: "M3",
          startMinute: 420,
          endMinute: 1860,
          note: "Entró tarde",
        },
      ],
    });
    if (!result.ok) throw new Error(result.error);
    expect(draftFromEntry(result.entries[0]!, "1")).toEqual(draft({ note: "Entró tarde" }));
  });

  it("tells a one hour shift from a guard that ran one hour longer", () => {
    expect(shiftMinutes(draft({ end: "08:00" }))).toEqual([420, 480]);
    expect(shiftMinutes(draft({ end: "08:00", endsNextDay: true }))).toEqual([420, 1920]);
    expect(shiftMinutes(draft({ endsNextDay: true }))).toEqual([420, 1860]);
    const entry = { staffId: "a", kind: "guard", unit: "M3", note: null } as const;
    expect(draftFromEntry({ ...entry, startMinute: 420, endMinute: 1920 }, "1")).toMatchObject({
      end: "08:00",
      endsNextDay: true,
    });
  });

  it("places an entry before 06:00 in the small hours of the next day", () => {
    const night = draft({ start: "02:00" });
    expect(shiftMinutes(night)).toEqual([1560, 1860]);
    const result = entriesFromDrafts([night]);
    if (!result.ok) throw new Error(result.error);
    expect(draftFromEntry(result.entries[0]!, "1")).toEqual(night);
    expect(shiftMinutes(draft({ start: "06:00", end: "14:00" }))).toEqual([360, 840]);
  });

  it("drops the times of an absence, which does not need a unit", () => {
    expect(entriesFromDrafts([draft({ kind: "leave", unit: "" })])).toMatchObject({
      ok: true,
      entries: [{ kind: "leave", unit: null, startMinute: null, endMinute: null }],
    });
  });

  it("names the row and the field to complete", () => {
    expect(entriesFromDrafts([])).toEqual({ ok: false, error: "Agregá al menos un agente." });
    expect(entriesFromDrafts([draft(), draft({ staffId: "" })])).toEqual({
      ok: false,
      error: "Fila 2: elegí el agente.",
    });
    expect(entriesFromDrafts([draft({ unit: " " })])).toEqual({
      ok: false,
      error: "Fila 1: indicá el móvil.",
    });
    expect(entriesFromDrafts([draft({ end: "" })])).toEqual({
      ok: false,
      error: "Fila 1: completá la entrada y la salida.",
    });
  });
});

it("shows hours and shifts as they are read aloud", () => {
  expect([0, 1440, 390].map(formatHours)).toEqual(["0 h", "24 h", "6 h 30 min"]);
  expect(formatShift(420, 1860)).toBe("07:00 a 07:00 del día siguiente");
  expect(formatShift(360, 840)).toBe("06:00 a 14:00");
});

it("offers active agents and the ones in use, telling equal names apart by DNI", () => {
  const staff = [
    { id: "a", dni: "1", name: "Ana Paz", isActive: true, balanceMinutes: 0 },
    { id: "b", dni: "2", name: "Ana Paz", isActive: true, balanceMinutes: 0 },
    { id: "c", dni: "3", name: "Luis Sol", isActive: false, balanceMinutes: 0 },
  ];
  expect(staffOptions(staff).map((item) => item.label)).toEqual(["Ana Paz · 1", "Ana Paz · 2"]);
  expect(staffOptions(staff, ["c"]).at(-1)).toEqual({ id: "c", label: "Luis Sol" });
});

it("puts the agents of the day first in the picker, keeping the rest in order", () => {
  const staff = [
    { id: "a", dni: "1", name: "Ana Paz", isActive: true, balanceMinutes: 0 },
    { id: "b", dni: "2", name: "Beto Gil", isActive: true, balanceMinutes: 0 },
    { id: "c", dni: "3", name: "Ceci Ríos", isActive: true, balanceMinutes: 0 },
  ];
  expect(staffOptions(staff, [], ["c", "b"]).map((item) => item.id)).toEqual(["b", "c", "a"]);
  expect(staffOptions(staff).map((item) => item.id)).toEqual(["a", "b", "c"]);
});

it("orders the roster by unit, numbers in order, floating agents and absences last", () => {
  const row = (unit: string | null, kind: RosterDraft["kind"] = "guard") => ({ unit, kind });
  const rows = [
    row("M15"),
    row("Flotantes", "floating"),
    row(null, "leave"),
    row("Monte Vera"),
    row("M3"),
    row("M15"),
    row("", "floating"),
    row("M2"),
  ];
  expect(byUnit(rows)).toEqual([
    row("M2"),
    row("M3"),
    row("M15"),
    row("M15"),
    row("Monte Vera"),
    row("Flotantes", "floating"),
    row("", "floating"),
    row(null, "leave"),
  ]);
  expect(byUnit(rows)[2]).toBe(rows[0]);
});

it("sums the agents that work and their hours", () => {
  expect(
    daySummary([
      { kind: "guard", minutes: 1440 },
      { kind: "floating", minutes: 720 },
      { kind: "guard", minutes: null },
      { kind: "leave", minutes: null },
    ]),
  ).toBe("3 agentes · 36 h");
  expect(daySummary([{ kind: "guard", minutes: 750 }])).toBe("1 agente · 12 h 30 min");
  expect(daySummary([{ kind: "compensatory", minutes: null }])).toBe("Nadie de guardia");
});

it("describes every notice with its agent and date", () => {
  const name = (id: string) => (id === "a" ? "Agente A" : "?");
  const date = "2027-03-02";
  expect(
    [
      { kind: "missing_plan" as const, date },
      { kind: "unconfirmed" as const, date },
      { kind: "over_threshold" as const, staffId: "a", minutes: 480 },
      {
        kind: "pending_activity" as const,
        staffId: "a",
        date,
        activityId: "x",
        reason: "hours" as const,
      },
      {
        kind: "pending_activity" as const,
        staffId: "a",
        date,
        activityId: "y",
        reason: "guard_overlap" as const,
      },
      { kind: "compensatory_on_duty" as const, staffId: "a", date },
      { kind: "overlap" as const, staffId: "a", date },
      { kind: "holiday_hours" as const, agents: 2, minutes: 2040 },
    ].map((notice) => describeNotice(notice, name)),
  ).toEqual([
    "02/03: falta cargar la planificación.",
    "02/03: falta confirmar lo trabajado.",
    "Agente A superó las 160 h del mes por 8 h.",
    "02/03: faltan las horas del viaje de Agente A. Suma 0 h.",
    "02/03: falta el horario del evento de Agente A, que coincide con su guardia. Suma 0 h.",
    "02/03: Agente A está de guardia y tiene un compensatorio aprobado.",
    "02/03: Agente A tiene dos guardias con horarios superpuestos.",
    "2 agentes suman 34 h por guardias en feriado.",
  ]);
});

describe("trip place and hours", () => {
  const places = [
    { name: "Rosario", minutes: 720 },
    { name: "Esperanza", minutes: 390 },
  ];
  const draft = { kind: "trip" as const, description: "", hours: "", suggestedHours: false };

  it("brings the hours of the latest trip to a place already used, ignoring case and spaces", () => {
    expect(withPlace(draft, " rosario ", places)).toEqual({
      kind: "trip",
      description: " rosario ",
      hours: "12",
      suggestedHours: true,
    });
    expect(withPlace(draft, "Esperanza", places).hours).toBe("6,5");
  });

  it("lets suggested hours follow the place and clears them for a new place", () => {
    const suggested = withPlace(draft, "Rosario", places);
    expect(withPlace(suggested, "Esperanza", places).hours).toBe("6,5");
    expect(withPlace(suggested, "Santa Fe", places)).toMatchObject({
      hours: "",
      suggestedHours: false,
    });
  });

  it("never replaces hours typed by hand, nor gives hours to an event", () => {
    const typed = { ...draft, hours: "8" };
    expect(withPlace(typed, "Rosario", places).hours).toBe("8");
    expect(withPlace({ ...draft, kind: "event" as const }, "Rosario", places).hours).toBe("");
  });

  it("writes hours the way they are typed", () => {
    expect([360, 390, 725, 0].map(hoursText)).toEqual(["6", "6,5", "12,08", "0"]);
  });
});
