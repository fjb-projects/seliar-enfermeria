import { describe, expect, it } from "vitest";
import {
  computeReplacementHours,
  parseReplacementHours,
  type ReplacementEntry,
  type ReplacementRosterEntry,
} from "./replacement-hours";
import {
  createReplacementHoursService,
  type NewReplacementEntry,
  type ReplacementHoursTransaction,
} from "./replacement-hours.server";

const guard = (
  date: string,
  extra: Partial<ReplacementRosterEntry> = {},
): ReplacementRosterEntry => ({
  staffId: "r1",
  status: "confirmed",
  date,
  kind: "guard",
  unit: "Móvil 3",
  startMinute: 480,
  endMinute: 1920,
  ...extra,
});
const loaded = (minutes: number, voidedAt: Date | null = null) => ({ minutes, voidedAt });

describe("computeReplacementHours", () => {
  it("discounts confirmed guards from the loaded hours", () => {
    const result = computeReplacementHours(
      [loaded(360 * 60)],
      [guard("2027-01-03"), guard("2027-01-07", { unit: "Móvil 5" })],
    );
    expect(result).toMatchObject({
      loadedMinutes: 360 * 60,
      workedMinutes: 48 * 60,
      balanceMinutes: 312 * 60,
      lastGuardDate: "2027-01-07",
    });
    expect(result.guards.map(({ date, unit, minutes }) => [date, unit, minutes])).toEqual([
      ["2027-01-07", "Móvil 5", 1440],
      ["2027-01-03", "Móvil 3", 1440],
    ]);
  });
  it("shows planned guards without discounting them", () => {
    const result = computeReplacementHours([], [guard("2027-01-03", { status: "planned" })]);
    expect(result).toMatchObject({ balanceMinutes: 0, lastGuardDate: null, guards: [] });
    expect(result.planned).toMatchObject([{ date: "2027-01-03", discounts: false }]);
  });
  it("allows a negative balance", () => {
    expect(computeReplacementHours([], [guard("2027-01-03")]).balanceMinutes).toBe(-1440);
  });
  it("adds and subtracts adjustments and ignores voided entries", () => {
    const entries = [loaded(600), loaded(-120), loaded(6000, new Date())];
    expect(computeReplacementHours(entries, []).balanceMinutes).toBe(480);
  });
  it("shows guards before 2027 as last worked without discounting them", () => {
    const result = computeReplacementHours([], [guard("2026-12-31")]);
    expect(result).toMatchObject({ balanceMinutes: 0, lastGuardDate: "2026-12-31" });
    expect(result.guards).toMatchObject([{ minutes: 1440, discounts: false }]);
  });
  it("counts neither leave, nor a floating guard next to a unit, nor a stretch twice", () => {
    const result = computeReplacementHours(
      [],
      [
        guard("2027-01-03"),
        guard("2027-01-03", { kind: "floating", unit: "Flotante" }),
        guard("2027-01-03", { unit: "Móvil 9", startMinute: 1800, endMinute: 2040 }),
        guard("2027-01-10", { kind: "leave", unit: null, startMinute: null, endMinute: null }),
      ],
    );
    expect(result.workedMinutes).toBe(1440 + 120);
    expect(result.lastGuardDate).toBe("2027-01-03");
  });
});

describe("parseReplacementHours", () => {
  it.each([
    ["360", 21600],
    [" 12,5 ", 750],
    ["0.25", 15],
    ["0", null],
    ["-4", null],
    ["", null],
    ["10001", null],
    ["12h", null],
  ])("reads %j as %j minutes", (value, minutes) => {
    expect(parseReplacementHours(value)).toBe(minutes);
  });
});

function setup(roster: ReplacementRosterEntry[] = []) {
  const entries: (ReplacementEntry & NewReplacementEntry)[] = [];
  const statuses: Record<string, string> = {
    r1: "REEMPLAZANTE",
    r2: "REEMPLAZO E.70",
    p1: "TITULAR TD",
  };
  const own = <T extends { staffId: string }>(items: T[], staffId?: string) =>
    items.filter((item) => !staffId || item.staffId === staffId);
  const tx: ReplacementHoursTransaction = {
    findAdministrator: async (id) => (id === "admin" ? { name: "Admin" } : null),
    findStaff: async (id) => (statuses[id] ? { employmentStatus: statuses[id] } : null),
    listEntries: async (staffId) => own(entries, staffId),
    listRosterEntries: async (staffId) => own(roster, staffId),
    findOperation: async (id) => entries.find((entry) => entry.clientOperationId === id) ?? null,
    async insertEntry({ createdByUserId: _user, ...entry }) {
      if (entries.some((item) => item.clientOperationId === entry.clientOperationId)) return false;
      entries.push({
        ...entry,
        id: `e${entries.length + 1}`,
        createdAt: new Date(0),
        voidedAt: null,
        voidedByName: null,
        voidReason: null,
      });
      return true;
    },
    async voidEntry(id, { voidedByName, voidReason }) {
      const entry = entries.find((item) => item.id === id && !item.voidedAt);
      if (entry) Object.assign(entry, { voidedAt: new Date(0), voidedByName, voidReason });
      return Boolean(entry);
    },
  };
  return {
    entries,
    service: createReplacementHoursService({ transaction: (work) => work(tx) }),
  };
}
const input: NewReplacementEntry = {
  clientOperationId: "op1",
  staffId: "r1",
  kind: "causal",
  date: "2027-01-02",
  detail: "LAO de un agente, 15 días",
  minutes: 21600,
};

describe("replacement hours service", () => {
  it("loads a causal for replacements with and without E. and returns the balance", async () => {
    const { service } = setup([guard("2027-01-03")]);
    await service.add("admin", input);
    await service.add("admin", { ...input, clientOperationId: "op2", staffId: "r2" });
    expect(await service.agent("admin", { staffId: "r1" })).toMatchObject({
      balanceMinutes: 21600 - 1440,
      entries: [{ detail: "LAO de un agente, 15 días", createdByName: "Admin" }],
    });
    expect(await service.overview("admin")).toEqual({
      r1: { balanceMinutes: 20160, lastGuardDate: "2027-01-03" },
      r2: { balanceMinutes: 21600, lastGuardDate: null },
    });
  });
  it("saves a retried load once and rejects its key with other data", async () => {
    const { service, entries } = setup();
    await service.add("admin", input);
    await service.add("admin", input);
    await expect(service.add("admin", { ...input, minutes: 60 })).rejects.toThrow("clave");
    expect(entries).toHaveLength(1);
  });
  it.each([
    ["someone who is not a replacement", { staffId: "p1" }, "reemplazantes"],
    ["an unknown agent", { staffId: "x" }, "agente"],
    ["a causal that subtracts", { minutes: -60 }, "horas"],
    ["zero hours", { kind: "adjustment" as const, minutes: 0 }, "horas"],
  ])("rejects %s", async (_name, change, message) => {
    const { service, entries } = setup();
    await expect(service.add("admin", { ...input, ...change })).rejects.toThrow(message);
    expect(entries).toHaveLength(0);
  });
  it("accepts an adjustment that subtracts", async () => {
    const { service } = setup();
    await service.add("admin", { ...input, kind: "adjustment", minutes: -600 });
    expect((await service.agent("admin", { staffId: "r1" })).balanceMinutes).toBe(-600);
  });
  it("voids an entry once, keeping it in the history with its reason", async () => {
    const { service } = setup();
    await service.add("admin", input);
    await service.void("admin", { id: "e1", reason: "Mal cargada" });
    expect(await service.agent("admin", { staffId: "r1" })).toMatchObject({
      balanceMinutes: 0,
      entries: [{ voidReason: "Mal cargada", voidedByName: "Admin" }],
    });
    await expect(service.void("admin", { id: "e1", reason: "Otra vez" })).rejects.toThrow(
      "anulado",
    );
  });
  it("requires a current administrator for every operation", async () => {
    const { service, entries } = setup();
    await expect(service.overview("other")).rejects.toThrow("administración");
    await expect(service.agent("other", { staffId: "r1" })).rejects.toThrow("administración");
    await expect(service.add("other", input)).rejects.toThrow("administración");
    await expect(service.void("other", { id: "e1", reason: "x" })).rejects.toThrow(
      "administración",
    );
    expect(entries).toHaveLength(0);
  });
});
