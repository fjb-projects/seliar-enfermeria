import { describe, expect, it } from "vitest";
import { createEfaGuardsService, type EfaGuardTransaction } from "./efa-guards.server";

function createStore() {
  const guards: Array<{
    id: string;
    ownerUserId: string;
    startedAt: Date;
    endedAt: Date | null;
    declaredAtCentral: boolean;
    version: number;
  }> = [];
  const bases = [
    { id: "base-a", name: "Central", isActive: true },
    { id: "base-b", name: "Norte", isActive: true },
    { id: "base-c", name: "Sur", isActive: false },
  ];
  const events: Array<{
    guardId: string;
    baseId: string;
    baseName: string;
    actorUserId: string;
    sequence: number;
    action: "added" | "removed";
    occurredAt: Date;
  }> = [];
  const guardAudit: unknown[] = [];
  const hygienePeriods: Array<{
    id: string;
    guardId: string;
    availableAt: Date | null;
    notInformed: boolean;
  }> = [];
  const hygieneClosures: Array<{ guardId: string; actorUserId: string; operationId: string }> = [];
  let actor = { isActive: true, roles: ["efa"] as Array<"efa" | "admin"> };
  let now = new Date("2026-10-06T10:00:00.000Z");
  let databaseClockValue: unknown = now;
  const tx = {
    async findActor() {
      return actor;
    },
    async listBases() {
      return bases.filter((base) => base.isActive);
    },
    async listGuards(ownerUserId: string) {
      return guards
        .filter((guard) => guard.ownerUserId === ownerUserId)
        .map((guard) => ({ ...guard }));
    },
    async findGuard(id: string) {
      return guards.find((guard) => guard.id === id) ?? null;
    },
    async insertGuard(
      input: Pick<
        (typeof guards)[number],
        "id" | "ownerUserId" | "declaredAtCentral" | "startedAt"
      >,
    ) {
      guards.push({ ...input, endedAt: null, version: 1 });
    },
    async updateGuard(id: string, expectedVersion: number, next: Partial<(typeof guards)[number]>) {
      const guard = guards.find((item) => item.id === id);
      if (!guard || guard.version !== expectedVersion) throw new Error("stale-guard-version");
      Object.assign(guard, next);
    },
    async listBaseEvents(guardId: string) {
      return events
        .filter((event) => event.guardId === guardId)
        .sort((left, right) => left.sequence - right.sequence);
    },
    async appendBaseEvent(input: Omit<(typeof events)[number], "baseName" | "occurredAt">) {
      if (
        events.some((event) => event.guardId === input.guardId && event.sequence === input.sequence)
      ) {
        throw new Error("duplicate-guard-sequence");
      }
      events.push({
        ...input,
        baseName: bases.find((base) => base.id === input.baseId)!.name,
        occurredAt: now,
      });
    },
    async appendGuardAudit(input: unknown) {
      guardAudit.push(input);
    },
    async markOpenHygienePeriodsNotInformed(input: (typeof hygieneClosures)[number]) {
      hygieneClosures.push(input);
      const open = hygienePeriods.filter(
        (period) =>
          period.guardId === input.guardId && period.availableAt === null && !period.notInformed,
      );
      for (const period of open) period.notInformed = true;
      return open.length;
    },
    async databaseNow() {
      return databaseClockValue;
    },
  } satisfies EfaGuardTransaction;
  return {
    store: {
      async transaction<T>(work: (transaction: EfaGuardTransaction) => Promise<T>) {
        return work(tx);
      },
    },
    guards,
    events,
    guardAudit,
    hygienePeriods,
    hygieneClosures,
    setActor(next: typeof actor) {
      actor = next;
    },
    setNow(next: Date) {
      now = next;
      databaseClockValue = next;
    },
    setDatabaseNow(value: unknown) {
      databaseClockValue = value;
    },
  };
}

describe("EFA guard lifecycle service", () => {
  it("normalizes raw database timestamp strings for guard start and end", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    db.setDatabaseNow("2026-10-06T10:00:00.000Z");

    await service.start("user-1", { declaredAtCentral: true });
    expect(db.guards[0]!.startedAt).toEqual(new Date("2026-10-06T10:00:00.000Z"));
    expect(db.guardAudit[0]).toMatchObject({
      action: "started",
      afterState: { startedAt: "2026-10-06T10:00:00.000Z", endedAt: null },
    });

    db.setDatabaseNow("2026-10-06T18:00:00.000Z");
    await service.end("user-1", { guardId: "guard-1", expectedVersion: 1 });
    expect(db.guards[0]!.endedAt).toEqual(new Date("2026-10-06T18:00:00.000Z"));
  });

  it.each([
    ["invalid timestamp text", "not-a-timestamp"],
    ["missing timestamp", undefined],
    ["invalid Date", new Date(Number.NaN)],
  ])("rejects a %s without inserting a guard", async (_description, value) => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    db.setDatabaseNow(value);

    await expect(service.start("user-1", { declaredAtCentral: true })).rejects.toThrow(
      /hora válida de la base de datos/i,
    );
    expect(db.guards).toEqual([]);
    expect(db.guardAudit).toEqual([]);
  });

  it("requires a current EFA actor and an explicit Central declaration to start manually", async () => {
    const db = createStore();
    db.setActor({ isActive: true, roles: [] });
    await expect(
      createEfaGuardsService(db.store).start("user-1", { declaredAtCentral: true }),
    ).rejects.toThrow(/EFA/i);
    db.setActor({ isActive: true, roles: ["efa"] });
    const result = await createEfaGuardsService(db.store, { newId: () => "guard-1" }).start(
      "user-1",
      { declaredAtCentral: true },
    );
    expect(result).toEqual({ id: "guard-1" });
    expect(db.guards[0]).toMatchObject({
      ownerUserId: "user-1",
      endedAt: null,
      declaredAtCentral: true,
      version: 1,
    });
    expect(db.guardAudit[0]).toMatchObject({
      actorUserId: "user-1",
      action: "started",
      versionAfter: 1,
    });
  });

  it("allows one or more active bases, logs each add/remove with actor and time, and rejects stale edits", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("user-1", { declaredAtCentral: true });
    await service.setBases("user-1", {
      guardId: "guard-1",
      expectedVersion: 1,
      baseIds: ["base-a", "base-b"],
    });
    expect(db.events).toEqual([
      expect.objectContaining({ baseId: "base-a", action: "added", actorUserId: "user-1" }),
      expect.objectContaining({ baseId: "base-b", action: "added", actorUserId: "user-1" }),
    ]);
    await expect(
      service.setBases("user-1", { guardId: "guard-1", expectedVersion: 1, baseIds: ["base-a"] }),
    ).rejects.toThrow(/cambi/i);
    db.setNow(new Date("2026-10-06T10:30:00.000Z"));
    await service.setBases("user-1", {
      guardId: "guard-1",
      expectedVersion: 3,
      baseIds: ["base-b"],
    });
    expect(db.events.at(-1)).toMatchObject({
      baseId: "base-a",
      action: "removed",
      actorUserId: "user-1",
    });
  });

  it("returns authoritative membership for empty, changed, and unchanged selections", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("user-1", { declaredAtCentral: true });

    const initiallyEmpty = await service.setBases("user-1", {
      guardId: "guard-1",
      expectedVersion: 1,
      baseIds: [],
    });
    expect(initiallyEmpty).toMatchObject({ id: "guard-1", version: 1, bases: [], baseEvents: [] });
    expect(db.events).toHaveLength(0);

    const selected = await service.setBases("user-1", {
      guardId: "guard-1",
      expectedVersion: 1,
      baseIds: ["base-a"],
    });
    expect(selected).toMatchObject({
      id: "guard-1",
      version: 2,
      bases: [{ id: "base-a", name: "Central", isActive: true }],
      baseEvents: [{ baseId: "base-a", sequence: 2, action: "added" }],
    });
    const auditAfterSelection = [...db.guardAudit];

    const unchanged = await service.setBases("user-1", {
      guardId: "guard-1",
      expectedVersion: 2,
      baseIds: ["base-a"],
    });
    expect(unchanged).toEqual(selected);
    expect(db.guards[0]!.version).toBe(2);
    expect(db.events).toHaveLength(1);
    expect(db.guardAudit).toEqual(auditAfterSelection);

    const removedAll = await service.setBases("user-1", {
      guardId: "guard-1",
      expectedVersion: 2,
      baseIds: [],
    });
    expect(removedAll).toMatchObject({
      id: "guard-1",
      version: 3,
      bases: [],
      baseEvents: [
        { baseId: "base-a", sequence: 2, action: "added" },
        { baseId: "base-a", sequence: 3, action: "removed" },
      ],
    });
    expect(db.guards[0]!.version).toBe(3);
    expect(db.events).toHaveLength(2);
    expect(db.guardAudit).toEqual(auditAfterSelection);

    await expect(
      service.setBases("user-1", { guardId: "guard-1", expectedVersion: 2, baseIds: [] }),
    ).rejects.toThrow(/cambi/i);
    await expect(
      service.setBases("user-1", { guardId: "guard-1", expectedVersion: 3, baseIds: ["base-c"] }),
    ).rejects.toThrow(/activas/i);
  });

  it("replays membership by serialized mutation order when transaction timestamps arrive out of order", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("user-1", { declaredAtCentral: true });
    db.setNow(new Date("2026-10-06T12:00:00.000Z"));
    await service.setBases("user-1", {
      guardId: "guard-1",
      expectedVersion: 1,
      baseIds: ["base-a"],
    });
    db.setNow(new Date("2026-10-06T09:00:00.000Z"));
    await service.setBases("user-1", {
      guardId: "guard-1",
      expectedVersion: 2,
      baseIds: ["base-b"],
    });
    const [guard] = await service.list("user-1");
    expect(guard!.bases.map((base) => base.id)).toEqual(["base-b"]);
    expect(db.events.map((event) => event.sequence)).toEqual([2, 3, 4]);
    expect(db.events[0]!.occurredAt.getTime()).toBeGreaterThan(db.events[2]!.occurredAt.getTime());
  });

  it("serializes concurrent base changes through the expected guard version", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("user-1", { declaredAtCentral: true });
    const attempts = await Promise.allSettled([
      service.setBases("user-1", {
        guardId: "guard-1",
        expectedVersion: 1,
        baseIds: ["base-a"],
      }),
      service.setBases("user-1", {
        guardId: "guard-1",
        expectedVersion: 1,
        baseIds: ["base-b"],
      }),
    ]);
    expect(attempts.filter((attempt) => attempt.status === "fulfilled")).toHaveLength(1);
    expect(attempts.filter((attempt) => attempt.status === "rejected")).toHaveLength(1);
    expect(db.events).toHaveLength(1);
    expect(db.events[0]!.sequence).toBe(2);
    expect(db.guards[0]!.version).toBe(2);
  });

  it("prevents access to another EFA owner's guards", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("owner-1", { declaredAtCentral: true });
    await expect(service.list("other-efa")).resolves.toEqual([]);
    await expect(
      service.end("other-efa", { guardId: "guard-1", expectedVersion: 1 }),
    ).rejects.toThrow(/propias guardias/i);
  });

  it("lists only the actor's own guards for administrators too", async () => {
    const db = createStore();
    const ids = ["guard-owner", "guard-admin"];
    const service = createEfaGuardsService(db.store, { newId: () => ids.shift()! });
    await service.start("owner-1", { declaredAtCentral: true });
    db.setActor({ isActive: true, roles: ["efa", "admin"] });
    await service.start("admin-1", { declaredAtCentral: true });

    const listed = await service.list("admin-1");
    expect(listed.map((guard) => guard.id)).toEqual(["guard-admin"]);
    expect(listed.every((guard) => guard.ownerUserId === "admin-1")).toBe(true);
  });

  it("allows active revoked-EFA accounts to read only their guards without granting mutations", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("user-1", { declaredAtCentral: true });
    const auditsBefore = [...db.guardAudit];
    db.setActor({ isActive: true, roles: [] });

    await expect(service.list("user-1")).resolves.toHaveLength(1);
    await expect(service.list("other-user")).resolves.toEqual([]);
    await expect(service.listActiveBases("user-1")).rejects.toThrow(/EFA/i);
    await expect(service.start("user-1", { declaredAtCentral: true })).rejects.toThrow(/EFA/i);
    await expect(
      service.setBases("user-1", { guardId: "guard-1", expectedVersion: 1, baseIds: ["base-a"] }),
    ).rejects.toThrow(/EFA/i);
    await expect(service.end("user-1", { guardId: "guard-1", expectedVersion: 1 })).rejects.toThrow(
      /EFA/i,
    );
    expect(db.guards[0]!.endedAt).toBeNull();
    expect(db.guards[0]!.version).toBe(1);
    expect(db.guardAudit).toEqual(auditsBefore);

    db.setActor({ isActive: false, roles: [] });
    await expect(service.list("user-1")).rejects.toThrow(/inactiva/i);
  });

  it("ends only when explicitly requested and retains the ended guard", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("user-1", { declaredAtCentral: true });
    db.setNow(new Date("2026-10-06T18:00:00.000Z"));
    await service.end("user-1", { guardId: "guard-1", expectedVersion: 1 });
    expect(db.guards).toHaveLength(1);
    expect(db.guards[0]!.version).toBe(2);
    expect(db.guards[0]!.endedAt).toEqual(new Date("2026-10-06T18:00:00.000Z"));
    expect(db.guardAudit.at(-1)).toMatchObject({
      actorUserId: "user-1",
      action: "ended",
      versionBefore: 1,
      versionAfter: 2,
    });
    await expect(
      service.setBases("user-1", { guardId: "guard-1", expectedVersion: 2, baseIds: [] }),
    ).rejects.toThrow(/terminada/i);
    expect(db.events).toHaveLength(0);
  });

  it("flags open hygiene periods as not informed in the same close without blocking it", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("user-1", { declaredAtCentral: true });
    db.hygienePeriods.push(
      { id: "open", guardId: "guard-1", availableAt: null, notInformed: false },
      {
        id: "closed",
        guardId: "guard-1",
        availableAt: new Date("2026-10-06T11:00:00.000Z"),
        notInformed: false,
      },
    );
    db.setNow(new Date("2026-10-06T18:00:00.000Z"));

    await service.end("user-1", { guardId: "guard-1", expectedVersion: 1 });

    expect(db.guards[0]!.endedAt).toEqual(new Date("2026-10-06T18:00:00.000Z"));
    expect(db.hygienePeriods.map((period) => [period.id, period.notInformed])).toEqual([
      ["open", true],
      ["closed", false],
    ]);
    expect(db.hygienePeriods[0]!.availableAt).toBeNull();
    expect(db.hygieneClosures).toEqual([
      { guardId: "guard-1", actorUserId: "user-1", operationId: "guard-1" },
    ]);
  });

  it("closes a guard that has no open hygiene periods and never marks a rejected close", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("user-1", { declaredAtCentral: true });
    db.hygienePeriods.push({
      id: "open",
      guardId: "guard-1",
      availableAt: null,
      notInformed: false,
    });
    await expect(service.end("user-1", { guardId: "guard-1", expectedVersion: 9 })).rejects.toThrow(
      /cambió/i,
    );
    expect(db.hygieneClosures).toEqual([]);
    expect(db.hygienePeriods[0]!.notInformed).toBe(false);
    db.hygienePeriods.length = 0;
    await service.end("user-1", { guardId: "guard-1", expectedVersion: 1 });
    expect(db.guards[0]!.endedAt).not.toBeNull();
    expect(db.hygieneClosures).toHaveLength(1);
  });

  it("lets only administrators correct a retained end time and audits the previous value", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("owner-1", { declaredAtCentral: true });
    db.setNow(new Date("2026-10-06T18:00:00.000Z"));
    await service.end("owner-1", { guardId: "guard-1", expectedVersion: 1 });
    db.setActor({ isActive: true, roles: ["efa"] });
    await expect(
      service.correctEnd("efa-1", {
        guardId: "guard-1",
        expectedVersion: 2,
        endedAt: new Date("2026-10-06T18:30:00Z"),
      }),
    ).rejects.toThrow(/administraci/i);
    db.setActor({ isActive: true, roles: ["admin"] });
    await service.correctEnd("admin-1", {
      guardId: "guard-1",
      expectedVersion: 2,
      endedAt: new Date("2026-10-06T18:30:00Z"),
    });
    expect(db.guards[0]!.endedAt).toEqual(new Date("2026-10-06T18:30:00Z"));
    expect(db.guardAudit.at(-1)).toMatchObject({
      actorUserId: "admin-1",
      action: "end_corrected",
      beforeState: { endedAt: "2026-10-06T18:00:00.000Z" },
      afterState: { endedAt: "2026-10-06T18:30:00.000Z" },
    });
  });

  it("rejects correcting the end time of an open guard without changing history", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("owner-1", { declaredAtCentral: true });
    db.setActor({ isActive: true, roles: ["admin"] });
    const guardBefore = { ...db.guards[0]! };
    const auditBefore = [...db.guardAudit];

    await expect(
      service.correctEnd("admin-1", {
        guardId: "guard-1",
        expectedVersion: 1,
        endedAt: new Date("2026-10-06T18:30:00Z"),
      }),
    ).rejects.toThrow(/abierta|en curso|terminada/i);

    expect(db.guards[0]).toEqual(guardBefore);
    expect(db.guardAudit).toEqual(auditBefore);
  });

  it("lets an administrator finalize another user's forgotten guard at the real end time", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("owner-1", { declaredAtCentral: true });
    db.hygienePeriods.push({
      id: "open",
      guardId: "guard-1",
      availableAt: null,
      notInformed: false,
    });
    db.setNow(new Date("2026-10-07T08:00:00.000Z"));
    db.setActor({ isActive: true, roles: ["admin"] });

    await service.finalizeAsAdmin("admin-1", {
      guardId: "guard-1",
      expectedVersion: 1,
      endedAt: new Date("2026-10-06T18:00:00Z"),
    });

    expect(db.guards[0]).toMatchObject({
      ownerUserId: "owner-1",
      endedAt: new Date("2026-10-06T18:00:00Z"),
      version: 2,
    });
    expect(db.guardAudit.at(-1)).toMatchObject({
      actorUserId: "admin-1",
      action: "ended",
      versionBefore: 1,
      versionAfter: 2,
      beforeState: { endedAt: null },
      afterState: { endedAt: "2026-10-06T18:00:00.000Z" },
    });
    expect(db.hygienePeriods[0]!.notInformed).toBe(true);
    expect(db.hygieneClosures).toEqual([
      { guardId: "guard-1", actorUserId: "admin-1", operationId: "guard-1" },
    ]);
  });

  it("rejects finalizing without administration, a closed guard, or an end outside start and now", async () => {
    const db = createStore();
    const service = createEfaGuardsService(db.store, { newId: () => "guard-1" });
    await service.start("owner-1", { declaredAtCentral: true });
    db.setNow(new Date("2026-10-06T20:00:00.000Z"));
    const input = (endedAt: string, expectedVersion = 1) => ({
      guardId: "guard-1",
      expectedVersion,
      endedAt: new Date(endedAt),
    });
    const guardBefore = { ...db.guards[0]! };

    db.setActor({ isActive: true, roles: ["efa"] });
    await expect(service.finalizeAsAdmin("efa-1", input("2026-10-06T18:00:00Z"))).rejects.toThrow(
      /administraci/i,
    );
    db.setActor({ isActive: true, roles: ["admin"] });
    await expect(service.finalizeAsAdmin("admin-1", input("2026-10-06T09:00:00Z"))).rejects.toThrow(
      "La hora de cierre no puede ser anterior al inicio.",
    );
    await expect(service.finalizeAsAdmin("admin-1", input("2026-10-06T21:00:00Z"))).rejects.toThrow(
      "La hora de cierre no puede ser posterior a la hora actual.",
    );
    await expect(
      service.finalizeAsAdmin("admin-1", input("2026-10-06T18:00:00Z", 7)),
    ).rejects.toThrow(/cambió/i);
    expect(db.guards[0]).toEqual(guardBefore);
    expect(db.hygieneClosures).toEqual([]);

    await service.finalizeAsAdmin("admin-1", input("2026-10-06T18:00:00Z"));
    await expect(
      service.finalizeAsAdmin("admin-1", input("2026-10-06T19:00:00Z", 2)),
    ).rejects.toThrow("La guardia ya está terminada.");
  });
});
