import { describe, expect, it } from "vitest";
import {
  computeMonthlyLedger,
  tripMinutes,
  type LedgerActivity,
  type LedgerEntry,
  type MonthlyLedgerInput,
} from "./compensatory-daily-ledger";

const h = (hours: number) => hours * 60;
const guard = (
  date: string,
  start: number,
  end: number,
  overrides: Partial<LedgerEntry> = {},
): LedgerEntry => ({
  date,
  staffId: "a",
  kind: "guard",
  unit: "M3",
  startMinute: h(start),
  endMinute: h(end),
  ...overrides,
});
const trip = (overrides: Partial<LedgerActivity> = {}): LedgerActivity => ({
  id: "t1",
  staffId: "a",
  date: "2027-03-10",
  kind: "trip",
  distanceKm: 170,
  startMinute: null,
  endMinute: null,
  ...overrides,
});
const ledger = (input: Partial<MonthlyLedgerInput>) =>
  computeMonthlyLedger({
    year: 2027,
    month: 3,
    entries: [],
    activities: [],
    holidays: [],
    ...input,
  });
const agent = (input: Partial<MonthlyLedgerInput>, staffId = "a") =>
  ledger(input).find((item) => item.staffId === staffId);
/** Seven 24 h guards from the 1st, one every four days: 168 h. */
const sevenGuards = [1, 5, 9, 13, 17, 21, 25].map((day) =>
  guard(`2027-03-${String(day).padStart(2, "0")}`, 0, 24),
);

describe("guard hours", () => {
  it("splits a guard that crosses into the next month", () => {
    const entries = [guard("2027-03-31", 7, 31)];
    expect(agent({ entries })?.guardMinutes).toBe(h(17));
    expect(agent({ month: 4, entries })?.guardMinutes).toBe(h(7));
  });

  it("never counts the same stretch twice", () => {
    const entries = [guard("2027-03-02", 8, 20), guard("2027-03-02", 14, 22, { unit: "M11" })];
    expect(agent({ entries })?.guardMinutes).toBe(h(14));
  });

  it("gives no hours to an agent on leave or taking a compensatory", () => {
    for (const kind of ["leave", "compensatory"] as const) {
      const entries = [guard("2027-03-02", 7, 31, { kind })];
      expect(agent({ entries })).toBeUndefined();
    }
  });

  it("counts a floating guard unless the agent has a unit that same date", () => {
    const floating = guard("2027-03-02", 7, 31, { kind: "floating", unit: "Flotantes" });
    expect(agent({ entries: [floating] })?.guardMinutes).toBe(h(24));
    expect(agent({ entries: [floating, guard("2027-03-02", 8, 20)] })?.guardMinutes).toBe(h(12));
    expect(agent({ entries: [floating, guard("2027-03-03", 8, 20)] })?.guardMinutes).toBe(h(36));
  });
});

describe("excess and holiday", () => {
  it("accumulates both concepts: 168 h with 8 h on a holiday generate 16 h", () => {
    const entries = [...sevenGuards.slice(0, 6), guard("2027-03-23", 16, 40)];
    expect(agent({ entries, holidays: ["2027-03-23"] })).toMatchObject({
      guardMinutes: h(168),
      excessMinutes: h(8),
      holidayMinutes: h(8),
      generatedMinutes: h(16),
    });
  });

  it("has no excess at exactly 160 h", () => {
    const entries = [...sevenGuards.slice(0, 6), guard("2027-03-25", 0, 16)];
    expect(agent({ entries })).toMatchObject({ guardMinutes: h(160), excessMinutes: 0 });
  });

  it("counts only the hours inside the holiday, also from the previous month's last guard", () => {
    const entries = [guard("2026-12-31", 7, 31)];
    expect(agent({ year: 2027, month: 1, entries, holidays: ["2027-01-01"] })).toMatchObject({
      guardMinutes: h(7),
      holidayMinutes: h(7),
    });
  });
});

describe("trips", () => {
  it("uses the distance bands with inclusive upper limits", () => {
    expect([40, 100, 101, 250, 251, 470].map(tripMinutes)).toEqual([6, 6, 12, 12, 18, 18].map(h));
  });

  it("credits the whole band outside the guard, without adding to the 160 h or the holiday", () => {
    expect(agent({ activities: [trip()], holidays: ["2027-03-10"] })).toMatchObject({
      guardMinutes: 0,
      holidayMinutes: 0,
      tripMinutes: h(12),
      generatedMinutes: h(12),
      pending: [],
    });
  });

  it("gives nothing for a trip inside the own guard", () => {
    const activities = [trip({ startMinute: h(10), endMinute: h(18) })];
    expect(agent({ entries: [guard("2027-03-10", 7, 31)], activities })).toMatchObject({
      tripMinutes: 0,
      pending: [],
    });
  });

  it("credits only the real time outside the guard, up to the band", () => {
    const entries = [guard("2027-03-09", 8, 32)];
    const at = (start: number, end: number) =>
      agent({ entries, activities: [trip({ startMinute: h(start), endMinute: h(end) })] });
    expect(at(4, 12)?.tripMinutes).toBe(h(4));
    expect(at(4, 30)?.tripMinutes).toBe(h(12));
  });

  it("leaves the trip pending when the guard overlap cannot be known", () => {
    const entries = [guard("2027-03-10", 8, 32)];
    for (const activity of [trip(), trip({ startMinute: h(5) }), trip({ startMinute: h(20) })]) {
      expect(agent({ entries, activities: [activity] })).toMatchObject({
        tripMinutes: 0,
        pending: [{ activityId: "t1", reason: "guard_overlap" }],
      });
    }
  });

  it("leaves an unknown destination pending", () => {
    expect(agent({ activities: [trip({ distanceKm: null })] })).toMatchObject({
      tripMinutes: 0,
      pending: [{ activityId: "t1", reason: "destination" }],
    });
  });

  it("belongs to the month of its date", () => {
    expect(agent({ month: 4, activities: [trip()] })).toBeUndefined();
  });
});

describe("events", () => {
  const event = (overrides: Partial<LedgerActivity> = {}) =>
    trip({ id: "e1", kind: "event", distanceKm: null, ...overrides });

  it("credits 6 h without a schedule and the real time with one", () => {
    expect(agent({ activities: [event()] })?.eventMinutes).toBe(h(6));
    const activities = [event({ startMinute: h(14), endMinute: h(23) })];
    expect(agent({ activities })?.eventMinutes).toBe(h(9));
  });

  it("credits only the stretch outside the own guard", () => {
    const activities = [event({ startMinute: h(14), endMinute: h(23) })];
    const entries = [guard("2027-03-10", 8, 20)];
    expect(agent({ entries, activities })?.eventMinutes).toBe(h(3));
  });

  it("leaves an event without schedule pending when the agent is on duty that date", () => {
    expect(agent({ entries: [guard("2027-03-10", 8, 20)], activities: [event()] })).toMatchObject({
      eventMinutes: 0,
      pending: [{ activityId: "e1", reason: "guard_overlap" }],
    });
  });
});

it("keeps every agent apart", () => {
  const entries = [guard("2027-03-02", 6, 14), guard("2027-03-02", 14, 22, { staffId: "b" })];
  expect(ledger({ entries }).map((item) => [item.staffId, item.guardMinutes])).toEqual([
    ["a", h(8)],
    ["b", h(8)],
  ]);
});
