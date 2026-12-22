import { beforeEach, describe, expect, it } from "vitest";
import {
  createDailyRosterService,
  type ActivityRecord,
  type ApprovedCompensatory,
  type DailyRosterStore,
  type DailyRosterTransaction,
  type HolidayRecord,
  type MonthPeriod,
  type RosterAuditRecord,
  type RosterEntry,
  type RosterRecord,
} from "./daily-roster.server";

function createStore() {
  const state = {
    rosters: [] as RosterRecord[],
    activities: [] as ActivityRecord[],
    holidays: [] as HolidayRecord[],
    audits: [] as RosterAuditRecord[],
    operations: {} as Record<string, { payloadHash: string; resultId: string }>,
    periods: [] as (MonthPeriod & {
      year: number;
      month: number;
      reason: string;
      operationId: string;
    })[],
  };
  const context = {
    state,
    now: new Date("2027-03-03T15:00:00Z"),
    approved: [] as ApprovedCompensatory[],
    /** Active units of the EFA catalog, as the database returns them. */
    units: ["Móvil 15", "Movil 27", "Móvil 2"],
    /** Answers of the bank by key, also for periods that were reverted later. */
    recorded: new Map<string, string>(),
  };
  const put = <T extends { id: string }>(list: T[], item: T) => {
    list[list.findIndex((current) => current.id === item.id)] = structuredClone(item);
  };
  const between = <T extends { date: string }>(list: T[], from: string, to: string) =>
    structuredClone(list.filter((item) => item.date >= from && item.date <= to));
  const tx: DailyRosterTransaction = {
    findActor: async (id) =>
      ({
        admin: { isActive: true, isAdmin: true },
        other: { isActive: true, isAdmin: true },
        nurse: { isActive: true, isAdmin: false },
        inactive: { isActive: false, isAdmin: true },
      })[id] ?? null,
    databaseNow: async () => context.now,
    lock: async () => undefined,
    findOperation: async (actor, id) => context.state.operations[`${actor}:${id}`] ?? null,
    insertOperation: async (actor, id, _action, payloadHash, resultId) => {
      context.state.operations[`${actor}:${id}`] = { payloadHash, resultId };
    },
    insertAudit: async (audit) => void context.state.audits.push(structuredClone(audit)),
    listStaff: async () => [
      { id: "a", dni: "11111111", name: "Agente A", isActive: true, balanceMinutes: 0 },
      { id: "b", dni: "22222222", name: "Agente B", isActive: true, balanceMinutes: 0 },
    ],
    listRosters: async (from, to) => between(context.state.rosters, from, to),
    firstRosterDate: async () => context.state.rosters.map((item) => item.date).sort()[0] ?? null,
    insertRoster: async (roster) => void context.state.rosters.push(structuredClone(roster)),
    updateRoster: async (roster) => put(context.state.rosters, roster),
    listActivities: async (from, to) => between(context.state.activities, from, to),
    findActivity: async (id) => context.state.activities.find((item) => item.id === id) ?? null,
    insertActivity: async (item) => void context.state.activities.push(structuredClone(item)),
    updateActivity: async (item) => put(context.state.activities, item),
    listUnits: async () => [...context.units],
    listTripPlaces: async () => {
      const places = new Map<string, { name: string; minutes: number }>();
      for (const item of context.state.activities)
        if (item.kind === "trip" && item.status === "active" && item.minutes !== null)
          places.set(item.description!.trim().toLowerCase(), {
            name: item.description!.trim(),
            minutes: item.minutes,
          });
      return [...places].sort(([a], [b]) => a.localeCompare(b)).map(([, place]) => place);
    },
    listHolidays: async (from, to) => between(context.state.holidays, from, to),
    findHoliday: async (id) => context.state.holidays.find((item) => item.id === id) ?? null,
    insertHoliday: async (item) => void context.state.holidays.push(item),
    deleteHoliday: async (id) => {
      context.state.holidays = context.state.holidays.filter((item) => item.id !== id);
    },
    listApprovedCompensatories: async (from, to) => between(context.approved, from, to),
    listMonthPeriods: async (year, month) =>
      context.state.periods.filter((item) => item.year === year && item.month === month),
    listClosedMonths: async () =>
      context.state.periods.filter((item) => item.origin === "daily_roster"),
    recordPeriod: async (_userId, { annualNetMinutes: _annual, ...period }) => {
      const { periods } = context.state;
      const replayed = context.recorded.get(period.operationId);
      if (replayed) return { id: replayed };
      if (
        periods.some(
          (item) =>
            item.staffId === period.staffId &&
            item.year === period.year &&
            item.month === period.month,
        )
      )
        throw new Error("Ya existe un período para ese agente y fecha.");
      const id = `period-${periods.length + 1}`;
      periods.push({ ...period, id });
      context.recorded.set(period.operationId, id);
      return { id };
    },
  };
  const store: DailyRosterStore = {
    async transaction(work) {
      const snapshot = structuredClone(context.state);
      try {
        return await work(tx);
      } catch (error) {
        context.state = snapshot;
        throw error;
      }
    },
  };
  return Object.assign(context, { store });
}

const guard = (staffId: string, overrides: Partial<RosterEntry> = {}): RosterEntry => ({
  staffId,
  kind: "guard",
  unit: "M3",
  startMinute: 420,
  endMinute: 1860,
  note: null,
  ...overrides,
});

let store: ReturnType<typeof createStore>;
let service: ReturnType<typeof createDailyRosterService>;
let operation = 0;
const op = () => ({ clientOperationId: `op-${++operation}` });
const plan = (date: string, entries: RosterEntry[], expectedVersion: number | null = null) =>
  service.savePlan("admin", { ...op(), date, expectedVersion, entries });
const confirm = (
  date: string,
  entries: RosterEntry[],
  expectedVersion = 1,
  reason: string | null = null,
) => service.confirmDay("admin", { ...op(), date, expectedVersion, entries, reason });
const month = () => service.getMonth("admin", { year: 2027, month: 3 });
const tripInput = {
  id: null,
  expectedVersion: null,
  staffId: "a",
  date: "2027-03-02",
  kind: "trip" as const,
  description: "Destino nuevo",
  minutes: 720,
  startMinute: null,
  endMinute: null,
};

beforeEach(() => {
  store = createStore();
  service = createDailyRosterService(store.store);
});

describe("plan and confirmation", () => {
  it("places a relief of the small hours on the next calendar day", async () => {
    await service.addHoliday("admin", {
      ...op(),
      date: "2027-03-02",
      name: "Feriado",
      kind: "holiday",
    });
    const entries = [guard("a", { endMinute: 1560 }), guard("b", { startMinute: 1560 })];
    await plan("2027-03-01", entries);
    await confirm("2027-03-01", entries);
    expect((await month()).agents).toMatchObject([
      { staffId: "a", confirmed: { guardMinutes: 1140, holidayMinutes: 120 } },
      { staffId: "b", confirmed: { guardMinutes: 300, holidayMinutes: 300 } },
    ]);
  });

  it("lists the holidays of the whole year without counting them in another month", async () => {
    await service.addHoliday("admin", {
      ...op(),
      date: "2027-07-09",
      name: "Feriado",
      kind: "holiday",
    });
    expect((await month()).holidays).toMatchObject([{ date: "2027-07-09" }]);
  });

  it("shows a plan as a projection and counts it only once confirmed", async () => {
    await plan("2027-03-01", [guard("a")]);
    expect((await month()).agents).toMatchObject([
      { staffId: "a", confirmed: null, projected: { guardMinutes: 1440 } },
    ]);
    await confirm("2027-03-01", [guard("b")]);
    const { agents, days } = await month();
    expect(agents).toMatchObject([
      { staffId: "b", confirmed: { guardMinutes: 1440 }, projected: { guardMinutes: 1440 } },
    ]);
    expect(days).toEqual([{ date: "2027-03-01", status: "confirmed" }]);
    const { roster } = await service.getDay("admin", { date: "2027-03-01" });
    expect(roster).toMatchObject({
      status: "confirmed",
      version: 2,
      planned: [{ staffId: "a" }],
      worked: [{ staffId: "b" }],
      confirmedByUserId: "admin",
    });
  });

  it("refuses to confirm before the last guard ends", async () => {
    await plan("2027-03-02", [guard("a"), guard("b", { startMinute: 360, endMinute: 840 })]);
    // The 24 h guard of the 2nd ends on the 3rd at 7:00 in Argentina (10:00 UTC).
    store.now = new Date("2027-03-03T09:59:00Z");
    await expect(confirm("2027-03-02", [guard("a")])).rejects.toThrow("guardias en curso");
    expect(store.state.rosters[0]).toMatchObject({ status: "planned", version: 1 });
    store.now = new Date("2027-03-03T10:00:00Z");
    await confirm("2027-03-02", [guard("a")]);
    expect(store.state.rosters[0]).toMatchObject({ status: "confirmed", version: 2 });
  });

  it("requires a plan before confirming and freezes it afterwards", async () => {
    await expect(confirm("2027-03-01", [guard("a")])).rejects.toThrow();
    await plan("2027-03-01", [guard("a")]);
    await confirm("2027-03-01", [guard("a")]);
    await expect(plan("2027-03-01", [guard("b")], 2)).rejects.toThrow("ya está confirmado");
  });

  it("asks for a reason to correct a confirmed date and audits both states", async () => {
    await plan("2027-03-01", [guard("a")]);
    await confirm("2027-03-01", [guard("a")]);
    await expect(confirm("2027-03-01", [guard("b")], 2)).rejects.toThrow("motivo");
    await confirm("2027-03-01", [guard("b")], 2, "Reemplazo informado tarde");
    expect(store.state.audits.map((audit) => audit.action)).toEqual([
      "planned",
      "confirmed",
      "corrected",
    ]);
    expect(store.state.audits.at(-1)).toMatchObject({
      actorUserId: "admin",
      reason: "Reemplazo informado tarde",
      beforeState: { worked: [{ staffId: "a" }] },
      afterState: { worked: [{ staffId: "b" }] },
    });
  });

  it("rejects a stale version without writing", async () => {
    await plan("2027-03-01", [guard("a")]);
    await expect(plan("2027-03-01", [guard("b")])).rejects.toThrow("Otra persona");
    await plan("2027-03-01", [guard("b")], 1);
    await expect(confirm("2027-03-01", [guard("a")], 1)).rejects.toThrow("Otra persona");
    expect(store.state.rosters).toMatchObject([{ version: 2, planned: [{ staffId: "b" }] }]);
  });

  it("repeats an operation without duplicating it and refuses the same key with other data", async () => {
    const input = {
      clientOperationId: "same",
      date: "2027-03-01",
      expectedVersion: null,
      entries: [guard("a")],
    };
    const first = await service.savePlan("admin", input);
    expect(await service.savePlan("admin", input)).toEqual(first);
    expect(store.state.audits).toHaveLength(1);
    await expect(service.savePlan("admin", { ...input, entries: [guard("b")] })).rejects.toThrow(
      "ya fue usada",
    );
  });

  it("validates agents, units and times, and drops the times of an absence", async () => {
    await expect(plan("2027-03-01", [])).rejects.toThrow("al menos un agente");
    await expect(plan("2027-03-01", [guard("zzz")])).rejects.toThrow("agente");
    await expect(plan("2027-03-01", [guard("a", { unit: " " })])).rejects.toThrow("móvil");
    await expect(plan("2027-03-01", [guard("a", { endMinute: 420 })])).rejects.toThrow("horarios");
    await expect(plan("2027-02-30", [guard("a")])).rejects.toThrow("fecha");
    expect(store.state.rosters).toEqual([]);
    await plan("2027-03-01", [guard("a", { kind: "leave" })]);
    expect(store.state.rosters[0]?.planned).toMatchObject([
      { kind: "leave", startMinute: null, endMinute: null },
    ]);
  });
});

it("is available only to active administrators", async () => {
  for (const user of ["nurse", "inactive", "unknown"]) {
    const input = { ...op(), date: "2027-03-01", expectedVersion: null, entries: [guard("a")] };
    await expect(service.savePlan(user, input)).rejects.toThrow();
    await expect(service.getDay(user, { date: "2027-03-01" })).rejects.toThrow();
    await expect(service.getMonth(user, { year: 2027, month: 3 })).rejects.toThrow();
  }
  expect(store.state.rosters).toEqual([]);
});

describe("trips, events and configuration", () => {
  it("requires the place and the hours of a trip and counts the hours as typed", async () => {
    await expect(
      service.saveActivity("admin", { ...op(), ...tripInput, description: " " }),
    ).rejects.toThrow("Indicá el lugar del viaje.");
    await expect(
      service.saveActivity("admin", { ...op(), ...tripInput, minutes: null }),
    ).rejects.toThrow("Indicá las horas del viaje.");
    for (const minutes of [72 * 60 + 1, -1, 1.5])
      await expect(
        service.saveActivity("admin", { ...op(), ...tripInput, minutes }),
      ).rejects.toThrow("entre 0 y 72");
    expect(store.state.activities).toEqual([]);

    await plan("2027-03-02", [guard("a")]);
    const { id } = await service.saveActivity("admin", {
      ...op(),
      ...tripInput,
      startMinute: 600,
      endMinute: 1080,
    });
    expect((await month()).agents).toMatchObject([
      { staffId: "a", projected: { guardMinutes: 1440, tripMinutes: 720, pending: [] } },
    ]);
    await service.saveActivity("admin", {
      ...op(),
      ...tripInput,
      id,
      expectedVersion: 1,
      description: "Otro lugar",
      minutes: 390,
    });
    expect(store.state.activities[0]).toMatchObject({ description: "Otro lugar", minutes: 390 });
    expect((await month()).agents[0]!.projected.tripMinutes).toBe(390);
  });

  it("suggests each place already used with the hours of its latest trip", async () => {
    await service.saveActivity("admin", { ...op(), ...tripInput, description: "Rosario" });
    await service.saveActivity("admin", {
      ...op(),
      ...tripInput,
      date: "2027-03-05",
      description: "Córdoba",
      minutes: 1080,
    });
    await service.saveActivity("admin", {
      ...op(),
      ...tripInput,
      kind: "event",
      description: "Evento",
      minutes: 999,
    });
    expect(store.state.activities[2]).toMatchObject({ kind: "event", minutes: null });
    expect((await month()).tripPlaces).toEqual([
      { name: "Córdoba", minutes: 1080 },
      { name: "Rosario", minutes: 720 },
    ]);
  });

  it("offers the units of the EFA catalog in number order", async () => {
    expect((await month()).units).toEqual(["Móvil 2", "Móvil 15", "Movil 27"]);
  });

  it("keeps an old trip without hours pending", async () => {
    store.state.activities.push({
      ...tripInput,
      id: "old",
      minutes: null,
      status: "active",
      version: 1,
      createdByUserId: "admin",
    });
    expect((await month()).notices).toContainEqual(
      expect.objectContaining({ kind: "pending_activity", staffId: "a", reason: "hours" }),
    );
  });

  it("stops counting a voided trip and requires the reason", async () => {
    const { id } = await service.saveActivity("admin", { ...op(), ...tripInput });
    const input = { id, expectedVersion: 1 };
    await expect(service.voidActivity("admin", { ...op(), ...input, reason: " " })).rejects.toThrow(
      "motivo",
    );
    await service.voidActivity("admin", { ...op(), ...input, reason: "Suspendido" });
    expect((await month()).agents).toEqual([]);
    await expect(
      service.saveActivity("admin", { ...op(), ...tripInput, id, expectedVersion: 2 }),
    ).rejects.toThrow("anulado");
  });

  it("refuses a repeated holiday", async () => {
    const holiday = { date: "2027-03-24", name: "Feriado", kind: "holiday" as const };
    await service.addHoliday("admin", { ...op(), ...holiday });
    await expect(service.addHoliday("admin", { ...op(), ...holiday })).rejects.toThrow("ya está");
  });

  it("applies and removes a holiday from the calculation", async () => {
    await plan("2027-03-01", [guard("a")]);
    const { id } = await service.addHoliday("admin", {
      ...op(),
      date: "2027-03-02",
      name: "Feriado",
      kind: "non_working",
    });
    expect((await month()).agents[0]?.projected.holidayMinutes).toBe(420);
    await service.removeHoliday("admin", { ...op(), id });
    expect((await month()).agents[0]?.projected.holidayMinutes).toBe(0);
    expect(store.state.audits.at(-1)).toMatchObject({ entity: "holiday", action: "removed" });
  });
});

describe("month boundary and notices", () => {
  it("brings the hours of the previous month's last guard", async () => {
    await plan("2027-02-28", [guard("a")]);
    await confirm("2027-02-28", [guard("a")]);
    expect((await month()).agents).toMatchObject([{ confirmed: { guardMinutes: 420 } }]);
  });

  it("warns about missing and unconfirmed dates up to tomorrow", async () => {
    await plan("2027-03-01", [guard("a")]);
    await plan("2027-03-03", [guard("a")]);
    expect((await month()).notices).toEqual([
      { kind: "unconfirmed", date: "2027-03-01" },
      { kind: "missing_plan", date: "2027-03-02" },
      { kind: "missing_plan", date: "2027-03-04" },
    ]);
  });

  it("warns about overlapping units and duty with an approved compensatory", async () => {
    store.approved = [{ staffId: "b", date: "2027-03-03" }];
    await plan("2027-03-03", [guard("a"), guard("a", { unit: "M11" }), guard("b")]);
    expect((await month()).notices).toEqual([
      { kind: "missing_plan", date: "2027-03-04" },
      { kind: "compensatory_on_duty", staffId: "b", date: "2027-03-03" },
      { kind: "overlap", staffId: "a", date: "2027-03-03" },
    ]);
  });

  it("warns when an agent goes over 160 confirmed hours", async () => {
    store.now = new Date("2027-03-31T15:00:00Z");
    for (const day of ["01", "05", "09", "13", "17", "21", "25"]) {
      await plan(`2027-03-${day}`, [guard("a")]);
      await confirm(`2027-03-${day}`, [guard("a")]);
    }
    expect((await month()).notices).toContainEqual({
      kind: "over_threshold",
      staffId: "a",
      minutes: 480,
    });
  });
});

describe("cases found by the independent verification", () => {
  const noticeKinds = async (year: number, value: number) =>
    (await service.getMonth("admin", { year, month: value })).notices.map((notice) =>
      "date" in notice ? `${notice.kind} ${notice.date}` : notice.kind,
    );

  it("keeps an event pending in both totals while the next guard is only planned", async () => {
    await plan("2027-03-01", [guard("b")]);
    await confirm("2027-03-01", [guard("b")]);
    await plan("2027-03-02", [guard("a")]);
    await service.saveActivity("admin", {
      ...op(),
      ...tripInput,
      date: "2027-03-01",
      kind: "event",
      description: "Evento",
      // 04:00 of 2/3 plus the 6 h of an event without return reaches the planned guard at 07:00.
      startMinute: 1680,
    });
    const agent = (await month()).agents.find((item) => item.staffId === "a")!;
    expect(agent.projected).toMatchObject({
      eventMinutes: 0,
      pending: [{ reason: "guard_overlap" }],
    });
    expect(agent.confirmed).toMatchObject({
      guardMinutes: 0,
      eventMinutes: 0,
      pending: [{ reason: "guard_overlap" }],
    });
  });

  it("accepts a trip that starts in the small hours of the next calendar day", async () => {
    await service.saveActivity("admin", {
      ...op(),
      ...tripInput,
      date: "2027-03-01",
      startMinute: 1560,
      endMinute: 1800,
    });
    expect(store.state.activities[0]).toMatchObject({ startMinute: 1560, endMinute: 1800 });
  });

  it("credits a trip to the month in which it leaves", async () => {
    await plan("2027-03-31", [guard("b")]);
    await service.saveActivity("admin", {
      ...op(),
      ...tripInput,
      date: "2027-03-31",
      minutes: 360,
      startMinute: 1680,
      endMinute: 1980,
    });
    const tripMinutes = async (value: number) =>
      (await service.getMonth("admin", { year: 2027, month: value })).agents.find(
        (agent) => agent.staffId === "a",
      )?.projected.tripMinutes;
    expect(await tripMinutes(3)).toBeUndefined();
    expect(await tripMinutes(4)).toBe(360);
  });

  it("refuses to confirm while a planned guard is still running", async () => {
    store.now = new Date("2027-03-03T17:00:00Z");
    await plan("2027-03-03", [guard("a")]);
    await expect(confirm("2027-03-03", [guard("a", { endMinute: 800 })])).rejects.toThrow(
      "Todavía hay guardias en curso",
    );
  });

  it("reports the last days of the previous month and gaps after the first roster", async () => {
    store.now = new Date("2027-04-01T13:00:00Z");
    await plan("2027-03-30", [guard("a")]);
    await plan("2027-04-01", [guard("a")]);
    expect(await noticeKinds(2027, 4)).toEqual([
      "unconfirmed 2027-03-30",
      "missing_plan 2027-03-31",
      "missing_plan 2027-04-02",
    ]);
  });

  it("reports a month without any roster once the roster is in use", async () => {
    await plan("2027-01-20", [guard("a")]);
    expect(await noticeKinds(2027, 3)).toContain("missing_plan 2027-03-01");
    expect(await noticeKinds(2027, 4)).toEqual([]);
  });

  it("reports an overlap between two dates", async () => {
    await plan("2027-03-01", [guard("a", { endMinute: 1920 })]);
    await plan("2027-03-02", [guard("a", { unit: "M2" })]);
    expect((await month()).notices).toContainEqual({
      kind: "overlap",
      staffId: "a",
      date: "2027-03-02",
    });
  });

  it("summarizes the hours worked on holidays", async () => {
    await service.addHoliday("admin", {
      ...op(),
      date: "2027-03-01",
      name: "Feriado",
      kind: "holiday",
    });
    const entries = [guard("a"), guard("b")];
    await plan("2027-03-01", entries);
    await confirm("2027-03-01", entries);
    expect((await month()).notices).toContainEqual({
      kind: "holiday_hours",
      agents: 2,
      minutes: 2040,
    });
  });
});

describe("month closing", () => {
  const closing = (year = 2027, value = 2) => service.getClosing("admin", { year, month: value });
  const close = (staffId: string, expected: number, overrides = {}) =>
    service.closeAgentMonth("admin", {
      ...op(),
      year: 2027,
      month: 2,
      staffId,
      externalTakenMinutes: 0,
      expectedGeneratedMinutes: expected,
      ...overrides,
    });
  const trip = (overrides = {}) =>
    service.saveActivity("admin", {
      ...op(),
      ...tripInput,
      date: "2027-02-10",
      description: "Destino",
      minutes: 360,
      ...overrides,
    });

  /** Every date from 31/1 to 28/2: agent A on duty in `guards`, agent B the rest of the days. */
  async function february(guards: string[] = []) {
    store.now = new Date("2027-03-05T15:00:00Z");
    const dates = ["2027-01-31"];
    for (let day = 1; day <= 28; day++) dates.push(`2027-02-${String(day).padStart(2, "0")}`);
    for (const date of dates) {
      const entries = guards.includes(date)
        ? [guard("a")]
        : [guard("b", { kind: "leave", unit: null, startMinute: null, endMinute: null })];
      await plan(date, entries);
      await confirm(date, entries);
    }
  }
  const eightGuards = ["01", "04", "07", "10", "13", "16", "19", "22"].map(
    (day) => `2027-02-${day}`,
  );

  it("blocks the closing until the month ended, is confirmed and has nothing pending", async () => {
    store.now = new Date("2027-02-28T15:00:00Z");
    expect((await closing()).blockers).toEqual([{ kind: "month_running" }]);
    expect((await closing(2026, 12)).blockers).toEqual([{ kind: "before_start" }]);
    store.now = new Date("2027-03-05T15:00:00Z");
    expect((await closing()).blockers).toHaveLength(29);

    await february();
    expect((await closing()).blockers).toEqual([]);
    // A trip saved before trips had typed hours.
    store.state.activities.push({
      ...tripInput,
      id: "old",
      date: "2027-02-10",
      minutes: null,
      status: "active",
      version: 1,
      createdByUserId: "admin",
    });
    expect((await closing()).blockers).toEqual([
      { kind: "pending_activity", staffId: "a", date: "2027-02-10" },
    ]);
    await expect(close("a", 0)).rejects.toThrow("todavía no se puede cerrar");
    expect(store.state.periods).toEqual([]);
  });

  it("waits for the next month's dates that a trip of the last day can overlap", async () => {
    await february();
    await trip({ date: "2027-02-28", startMinute: 1380 });
    expect((await closing()).blockers).toEqual([{ kind: "unconfirmed", date: "2027-03-01" }]);
  });

  it("records the hours computed from the rosters with their breakdown", async () => {
    await february(eightGuards);
    await trip({ date: "2027-02-25" });
    const [agent] = (await closing()).agents;
    // 8 guards of 24 h = 192 h: 32 h over 160 h, plus a trip of 6 h.
    expect(agent).toMatchObject({
      staffId: "a",
      ledger: {
        guardMinutes: 11520,
        excessMinutes: 1920,
        tripMinutes: 360,
        generatedMinutes: 2280,
      },
      period: null,
    });
    await close("a", 2280, { externalTakenMinutes: 2880 });
    const [period] = store.state.periods;
    expect(period).toMatchObject({
      staffId: "a",
      year: 2027,
      month: 2,
      generatedMinutes: 2280,
      externalTakenMinutes: 2880,
      origin: "daily_roster",
    });
    expect(JSON.parse(period!.reason)).toMatchObject({
      period: "2027-02",
      excessHours: 32,
      tripHours: 6,
      trips: [["25/02", "Destino", 6]],
      takenHours: 48,
      netHours: -10,
    });
    expect((await closing()).agents[0]!.period).toMatchObject({ id: period!.id });
  });

  it("refuses hours that differ from the preview, repeats safely and never duplicates", async () => {
    await february(eightGuards);
    await expect(close("a", 60)).rejects.toThrow("Las horas del agente cambiaron");
    await expect(close("a", 1920, { externalTakenMinutes: -1 })).rejects.toThrow("positivo");
    const retry = { clientOperationId: "close-a" };
    const first = await close("a", 1920, retry);
    expect(await close("a", 1920, retry)).toEqual(first);
    await expect(close("a", 1920)).rejects.toThrow("Ya existe");
    expect(store.state.periods).toHaveLength(1);
    await expect(
      service.closeAgentMonth("nurse", {
        ...op(),
        year: 2027,
        month: 2,
        staffId: "b",
        externalTakenMinutes: 0,
        expectedGeneratedMinutes: 0,
      }),
    ).rejects.toThrow();
    await expect(service.getClosing("nurse", { year: 2027, month: 2 })).rejects.toThrow();
  });

  it("lists the compensatory dates without a request in the app", async () => {
    await february();
    const entries = ["a", "b"].map((staffId) =>
      guard(staffId, { kind: "compensatory", unit: null, startMinute: null, endMinute: null }),
    );
    store.approved = [{ staffId: "b", date: "2027-02-03" }];
    await confirm("2027-02-03", entries, 2, "Compensatorios");
    expect((await closing()).agents).toMatchObject([
      { staffId: "a", compensatoryDates: ["2027-02-03"], ledger: { generatedMinutes: 0 } },
    ]);
  });

  it("protects a closed agent's month and leaves the others editable", async () => {
    await february(eightGuards);
    const { id: tripId } = await trip({ date: "2027-02-25" });
    await close("a", 2280);
    const before = structuredClone(store.state);
    const refused = async (change: Promise<unknown>) => {
      await expect(change).rejects.toThrow("Agente A (02/2027)");
      expect(store.state).toEqual(before);
    };
    await refused(confirm("2027-02-01", [guard("b")], 2, "Corrección"));
    await refused(confirm("2027-01-31", [guard("a")], 2, "Corrección"));
    await refused(
      confirm(
        "2027-02-03",
        [guard("a", { kind: "compensatory", unit: null, startMinute: null, endMinute: null })],
        2,
        "Corrección",
      ),
    );
    await refused(trip({ date: "2027-02-12" }));
    await refused(
      service.voidActivity("admin", { ...op(), id: tripId, expectedVersion: 1, reason: "Error" }),
    );
    await refused(
      service.addHoliday("admin", {
        ...op(),
        date: "2027-02-01",
        name: "Feriado",
        kind: "holiday",
      }),
    );
    const tripChange = { id: tripId, expectedVersion: 1, date: "2027-02-25" };
    await refused(trip({ ...tripChange, minutes: 720 }));
    await refused(trip({ ...tripChange, description: "Otro lugar" }));
    // The stored breakdown shows the place as typed, so even its case counts.
    await refused(trip({ ...tripChange, description: "destino" }));
    store.state.activities.push({
      ...tripInput,
      id: "old",
      date: "2027-02-20",
      minutes: null,
      status: "active",
      version: 1,
      createdByUserId: "admin",
    });
    const withOld = structuredClone(store.state);
    await expect(trip({ id: "old", expectedVersion: 1, date: "2027-02-20" })).rejects.toThrow(
      "Agente A (02/2027)",
    );
    expect(store.state).toEqual(withOld);
    store.state.activities.pop();

    // Times are only a reference for a trip: changing them adds nothing to the month.
    await trip({ ...tripChange, startMinute: 600, endMinute: 900 });
    await confirm("2027-02-02", [guard("b")], 2, "Corrección");
    await trip({ staffId: "b", date: "2027-02-12" });

    store.state.periods = [];
    await confirm("2027-02-01", [guard("b")], 2, "Corrección");
  });

  it("refuses a retry whose period was reverted in the meantime", async () => {
    await february(eightGuards);
    const retry = { clientOperationId: "close-a" };
    await close("a", 1920, retry);
    store.state.periods = [];
    await expect(close("a", 1920, retry)).rejects.toThrow("ya fue revertido");
    await close("a", 1920);
    expect(store.state.periods).toHaveLength(1);
  });

  it("protects the stored trip list but not what adds nothing to the month", async () => {
    await february(eightGuards);
    const { id } = await trip({ date: "2027-02-25" });
    await close("a", 2280);
    await expect(trip({ id, expectedVersion: 1, date: "2027-02-26" })).rejects.toThrow(
      "meses ya cerrados",
    );
    // Typed with 0 h: the stored breakdown does not list it.
    await trip({ date: "2027-02-10", minutes: 0 });
  });

  it("does not wait for the next month's dates when a trip leaves after midnight", async () => {
    await february();
    await trip({ date: "2027-02-28", startMinute: 1560 });
    expect((await closing()).blockers).toEqual([]);
  });

  it("does not protect months that were imported or recorded by hand", async () => {
    await february(eightGuards);
    await close("a", 1920);
    store.state.periods[0]!.origin = "manual";
    await confirm("2027-02-01", [guard("b")], 2, "Corrección");
  });
});
