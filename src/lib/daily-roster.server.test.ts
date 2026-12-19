import { beforeEach, describe, expect, it } from "vitest";
import {
  createDailyRosterService,
  type ActivityRecord,
  type ApprovedCompensatory,
  type DailyRosterStore,
  type DailyRosterTransaction,
  type DestinationRecord,
  type HolidayRecord,
  type RosterAuditRecord,
  type RosterEntry,
  type RosterRecord,
} from "./daily-roster.server";

function createStore() {
  const state = {
    rosters: [] as RosterRecord[],
    activities: [] as ActivityRecord[],
    destinations: [] as DestinationRecord[],
    holidays: [] as HolidayRecord[],
    audits: [] as RosterAuditRecord[],
    operations: {} as Record<string, { payloadHash: string; resultId: string }>,
  };
  const context = {
    state,
    now: new Date("2027-03-03T15:00:00Z"),
    approved: [] as ApprovedCompensatory[],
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
      { id: "a", dni: "11111111", name: "Agente A", isActive: true },
      { id: "b", dni: "22222222", name: "Agente B", isActive: true },
    ],
    listRosters: async (from, to) => between(context.state.rosters, from, to),
    firstRosterDate: async () => context.state.rosters.map((item) => item.date).sort()[0] ?? null,
    insertRoster: async (roster) => void context.state.rosters.push(structuredClone(roster)),
    updateRoster: async (roster) => put(context.state.rosters, roster),
    listActivities: async (from, to) => between(context.state.activities, from, to),
    findActivity: async (id) => context.state.activities.find((item) => item.id === id) ?? null,
    insertActivity: async (item) => void context.state.activities.push(structuredClone(item)),
    updateActivity: async (item) => put(context.state.activities, item),
    listDestinations: async () => structuredClone(context.state.destinations),
    insertDestination: async (item) => void context.state.destinations.push(item),
    updateDestination: async (item) => put(context.state.destinations, item),
    listHolidays: async (from, to) => between(context.state.holidays, from, to),
    findHoliday: async (id) => context.state.holidays.find((item) => item.id === id) ?? null,
    insertHoliday: async (item) => void context.state.holidays.push(item),
    deleteHoliday: async (id) => {
      context.state.holidays = context.state.holidays.filter((item) => item.id !== id);
    },
    listApprovedCompensatories: async (from, to) => between(context.approved, from, to),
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
  destinationId: null,
  description: "Destino nuevo",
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
  it("keeps an unknown destination pending until it is added to the list", async () => {
    await service.saveActivity("admin", { ...op(), ...tripInput });
    expect((await month()).notices).toContainEqual(
      expect.objectContaining({
        kind: "pending_activity",
        staffId: "a",
        date: "2027-03-02",
        reason: "destination",
      }),
    );
    const { id: destinationId } = await service.saveDestination("admin", {
      ...op(),
      id: null,
      expectedVersion: null,
      name: "Destino Nuevo",
      distanceKm: 170,
    });
    const [activity] = store.state.activities;
    await service.saveActivity("admin", {
      ...op(),
      ...tripInput,
      id: activity!.id,
      expectedVersion: 1,
      destinationId,
    });
    const { agents, notices } = await month();
    expect(agents).toMatchObject([
      { staffId: "a", confirmed: null, projected: { tripMinutes: 720 } },
    ]);
    expect(notices).toEqual([]);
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

  it("refuses a repeated destination or holiday", async () => {
    const destination = { id: null, expectedVersion: null, distanceKm: 340 };
    await service.saveDestination("admin", { ...op(), ...destination, name: "Córdoba" });
    await expect(
      service.saveDestination("admin", { ...op(), ...destination, name: " cordoba " }),
    ).rejects.toThrow("ya está en la lista");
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

  it("keeps a trip pending in both totals while the next guard is only planned", async () => {
    await service.saveDestination("admin", {
      ...op(),
      id: null,
      expectedVersion: null,
      name: "Destino",
      distanceKm: 200,
    });
    await plan("2027-03-01", [guard("b")]);
    await confirm("2027-03-01", [guard("b")]);
    await plan("2027-03-02", [guard("a")]);
    await service.saveActivity("admin", {
      ...op(),
      ...tripInput,
      date: "2027-03-01",
      destinationId: store.state.destinations[0]!.id,
      description: null,
      startMinute: 1320,
    });
    const agent = (await month()).agents.find((item) => item.staffId === "a")!;
    expect(agent.projected).toMatchObject({
      tripMinutes: 0,
      pending: [{ reason: "guard_overlap" }],
    });
    expect(agent.confirmed).toMatchObject({
      guardMinutes: 0,
      tripMinutes: 0,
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
    await service.saveDestination("admin", {
      ...op(),
      id: null,
      expectedVersion: null,
      name: "Destino",
      distanceKm: 90,
    });
    await plan("2027-03-31", [guard("b")]);
    await service.saveActivity("admin", {
      ...op(),
      ...tripInput,
      date: "2027-03-31",
      destinationId: store.state.destinations[0]!.id,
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
