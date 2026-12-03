import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { getDatabase } from "../db/index.server";
import {
  accountAccess,
  accountRoleGrant,
  efaBase,
  efaGuard,
  efaGuardAudit,
  efaGuardBaseEvent,
  efaMobileHygienePeriod,
  efaMobileHygienePeriodAudit,
} from "../db/schema";
import { effectiveRoles, type AccountRole } from "./access";
import { hygieneAuditState } from "./efa-mobile-hygiene.server";

export type EfaGuardRecord = {
  id: string;
  ownerUserId: string;
  startedAt: Date;
  endedAt: Date | null;
  declaredAtCentral: boolean;
  version: number;
};
export type EfaGuardBase = { id: string; name: string; isActive: boolean };
export type EfaGuardBaseEvent = {
  guardId: string;
  baseId: string;
  baseName: string;
  actorUserId: string;
  sequence: number;
  action: "added" | "removed";
  occurredAt: Date;
};
export type EfaGuardAuditInput = {
  guardId: string;
  actorUserId: string;
  action: "started" | "ended" | "end_corrected";
  versionBefore: number | null;
  versionAfter: number;
  beforeState: { startedAt: string; endedAt: string | null } | null;
  afterState: { startedAt: string; endedAt: string | null };
};

type EfaActorRecord = { isActive: boolean; roles: AccountRole[] };
export interface EfaGuardTransaction {
  findActor(userId: string): Promise<EfaActorRecord | null>;
  listBases(activeOnly: boolean): Promise<EfaGuardBase[]>;
  listGuards(ownerUserId: string): Promise<EfaGuardRecord[]>;
  findGuard(guardId: string): Promise<EfaGuardRecord | null>;
  insertGuard(input: {
    id: string;
    ownerUserId: string;
    declaredAtCentral: boolean;
    startedAt: Date;
  }): Promise<void>;
  updateGuard(
    guardId: string,
    expectedVersion: number,
    next: Pick<EfaGuardRecord, "startedAt" | "endedAt" | "version">,
  ): Promise<void>;
  listBaseEvents(guardId: string): Promise<EfaGuardBaseEvent[]>;
  appendBaseEvent(input: Omit<EfaGuardBaseEvent, "baseName" | "occurredAt">): Promise<void>;
  appendGuardAudit(input: EfaGuardAuditInput): Promise<void>;
  /**
   * Flags every still-open hygiene period of the guard as "not informed" (available time stays
   * empty) and audits each change. Runs inside the guard close transaction; never blocks it.
   */
  markOpenHygienePeriodsNotInformed(input: {
    guardId: string;
    actorUserId: string;
    operationId: string;
  }): Promise<number>;
  databaseNow(): Promise<unknown>;
}
export interface EfaGuardStore {
  transaction<T>(work: (tx: EfaGuardTransaction) => Promise<T>): Promise<T>;
}

function asDatabaseTimestamp(value: unknown): Date {
  const timestamp =
    value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
  if (!timestamp || !Number.isFinite(timestamp.getTime())) {
    throw new Error("No se pudo obtener una hora válida de la base de datos.");
  }
  return timestamp;
}

/**
 * Replays a guard's base events (ordered by sequence) into its current base membership.
 * `bases` is the full catalog, used to fill missing names and the current active flag.
 */
export function currentGuardBases(
  events: readonly EfaGuardBaseEvent[],
  bases: readonly EfaGuardBase[],
): EfaGuardBase[] {
  const catalog = new Map(bases.map((base) => [base.id, base]));
  const selected = new Map<string, EfaGuardBase>();
  for (const event of events) {
    if (event.action === "added") {
      const base = catalog.get(event.baseId);
      selected.set(event.baseId, {
        id: event.baseId,
        name: event.baseName || base?.name || "Base histórica",
        isActive: base?.isActive ?? false,
      });
    } else {
      selected.delete(event.baseId);
    }
  }
  return [...selected.values()];
}

export type EfaGuardServiceDependencies = { newId?: () => string };
const randomId = () => crypto.randomUUID();
const toState = (guard: EfaGuardRecord) => ({
  startedAt: guard.startedAt.toISOString(),
  endedAt: guard.endedAt?.toISOString() ?? null,
});

export function createEfaGuardsService(
  store: EfaGuardStore,
  dependencies: EfaGuardServiceDependencies = {},
) {
  const newId = dependencies.newId ?? randomId;

  async function actor(tx: EfaGuardTransaction, userId: string, role: "efa" | "admin") {
    const current = await tx.findActor(userId);
    if (!current?.isActive) throw new Error("La cuenta está inactiva.");
    const roles = effectiveRoles(current.roles);
    if (!roles.includes(role)) {
      throw new Error(
        role === "admin"
          ? "Se requiere administración vigente."
          : "Se requiere acceso EFA vigente.",
      );
    }
    return roles;
  }

  async function readActor(tx: EfaGuardTransaction, userId: string) {
    const current = await tx.findActor(userId);
    if (!current?.isActive) throw new Error("La cuenta está inactiva.");
    return effectiveRoles(current.roles);
  }

  async function ownedOrAdmin(tx: EfaGuardTransaction, userId: string, guardId: string) {
    const roles = await actor(tx, userId, "efa");
    const current = await tx.findGuard(guardId);
    if (!current) throw new Error("No se encontró la guardia.");
    const guard = { ...current };
    if (guard.ownerUserId !== userId && !roles.includes("admin")) {
      throw new Error("Solo puedes consultar o modificar tus propias guardias.");
    }
    return guard;
  }

  function assertVersion(guard: EfaGuardRecord, expectedVersion: number) {
    if (guard.version !== expectedVersion)
      throw new Error("La guardia cambió; actualiza la lista antes de continuar.");
  }

  async function withEvents(tx: EfaGuardTransaction, guard: EfaGuardRecord) {
    const [events, bases] = await Promise.all([tx.listBaseEvents(guard.id), tx.listBases(false)]);
    return { ...guard, bases: currentGuardBases(events, bases), baseEvents: events };
  }

  return {
    async listActiveBases(userId: string) {
      return store.transaction(async (tx) => {
        await actor(tx, userId, "efa");
        return tx.listBases(true);
      });
    },

    async list(userId: string) {
      return store.transaction(async (tx) => {
        await readActor(tx, userId);
        const guards = await tx.listGuards(userId);
        return Promise.all(guards.map((guard) => withEvents(tx, guard)));
      });
    },

    async start(userId: string, input: { declaredAtCentral: true }) {
      return store.transaction(async (tx) => {
        await actor(tx, userId, "efa");
        if ((await tx.listGuards(userId)).some((guard) => guard.endedAt === null)) {
          throw new Error("Ya tienes una guardia abierta. Termínala antes de iniciar otra.");
        }
        const id = newId();
        const startedAt = asDatabaseTimestamp(await tx.databaseNow());
        await tx.insertGuard({
          id,
          ownerUserId: userId,
          declaredAtCentral: input.declaredAtCentral,
          startedAt,
        });
        await tx.appendGuardAudit({
          guardId: id,
          actorUserId: userId,
          action: "started",
          versionBefore: null,
          versionAfter: 1,
          beforeState: null,
          afterState: { startedAt: startedAt.toISOString(), endedAt: null },
        });
        return { id };
      });
    },

    async setBases(
      userId: string,
      input: { guardId: string; expectedVersion: number; baseIds: string[] },
    ) {
      return store.transaction(async (tx) => {
        const guard = await ownedOrAdmin(tx, userId, input.guardId);
        assertVersion(guard, input.expectedVersion);
        if (guard.endedAt) throw new Error("No se pueden cambiar bases de una guardia terminada.");
        const requested = [...new Set(input.baseIds)];
        const activeBases = await tx.listBases(true);
        if (requested.some((id) => !activeBases.some((base) => base.id === id))) {
          throw new Error("Solo puedes seguir bases activas del catálogo.");
        }
        const history = await tx.listBaseEvents(guard.id);
        const current = new Set<string>();
        for (const event of history) {
          if (event.action === "added") current.add(event.baseId);
          else current.delete(event.baseId);
        }
        const next = new Set(requested);
        const add = requested.filter((id) => !current.has(id));
        const remove = [...current].filter((id) => !next.has(id));
        if (!add.length && !remove.length) return withEvents(tx, guard);
        let sequence = guard.version;
        for (const baseId of [...add, ...remove]) {
          sequence += 1;
          await tx.updateGuard(guard.id, sequence - 1, {
            startedAt: guard.startedAt,
            endedAt: null,
            version: sequence,
          });
          await tx.appendBaseEvent({
            guardId: guard.id,
            baseId,
            actorUserId: userId,
            sequence,
            action: add.includes(baseId) ? "added" : "removed",
          });
        }
        return withEvents(tx, { ...guard, endedAt: null, version: sequence });
      });
    },

    async end(userId: string, input: { guardId: string; expectedVersion: number }) {
      return store.transaction(async (tx) => {
        const guard = await ownedOrAdmin(tx, userId, input.guardId);
        assertVersion(guard, input.expectedVersion);
        if (guard.endedAt) throw new Error("La guardia ya está terminada.");
        const endedAt = asDatabaseTimestamp(await tx.databaseNow());
        if (endedAt < guard.startedAt)
          throw new Error("La hora de cierre no puede ser anterior al inicio.");
        await tx.updateGuard(guard.id, guard.version, {
          startedAt: guard.startedAt,
          endedAt,
          version: guard.version + 1,
        });
        await tx.appendGuardAudit({
          guardId: guard.id,
          actorUserId: userId,
          action: "ended",
          versionBefore: guard.version,
          versionAfter: guard.version + 1,
          beforeState: toState(guard),
          afterState: { ...toState(guard), endedAt: endedAt.toISOString() },
        });
        await tx.markOpenHygienePeriodsNotInformed({
          guardId: guard.id,
          actorUserId: userId,
          operationId: newId(),
        });
      });
    },

    /**
     * Admin close of a guard its owner left open, at the end time the administrator states
     * (never the current time by default, so a forgotten guard does not accumulate hours).
     */
    async finalizeAsAdmin(
      userId: string,
      input: { guardId: string; expectedVersion: number; endedAt: Date },
    ) {
      return store.transaction(async (tx) => {
        await actor(tx, userId, "admin");
        const current = await tx.findGuard(input.guardId);
        if (!current) throw new Error("No se encontró la guardia.");
        const guard = { ...current };
        assertVersion(guard, input.expectedVersion);
        if (guard.endedAt) throw new Error("La guardia ya está terminada.");
        if (input.endedAt < guard.startedAt)
          throw new Error("La hora de cierre no puede ser anterior al inicio.");
        const now = asDatabaseTimestamp(await tx.databaseNow());
        if (input.endedAt > now)
          throw new Error("La hora de cierre no puede ser posterior a la hora actual.");
        await tx.updateGuard(guard.id, guard.version, {
          startedAt: guard.startedAt,
          endedAt: input.endedAt,
          version: guard.version + 1,
        });
        await tx.appendGuardAudit({
          guardId: guard.id,
          actorUserId: userId,
          action: "ended",
          versionBefore: guard.version,
          versionAfter: guard.version + 1,
          beforeState: toState(guard),
          afterState: { ...toState(guard), endedAt: input.endedAt.toISOString() },
        });
        await tx.markOpenHygienePeriodsNotInformed({
          guardId: guard.id,
          actorUserId: userId,
          operationId: newId(),
        });
      });
    },

    async correctEnd(
      userId: string,
      input: { guardId: string; expectedVersion: number; endedAt: Date },
    ) {
      return store.transaction(async (tx) => {
        await actor(tx, userId, "admin");
        const current = await tx.findGuard(input.guardId);
        if (!current) throw new Error("No se encontró la guardia.");
        const guard = { ...current };
        assertVersion(guard, input.expectedVersion);
        if (!guard.endedAt) throw new Error("No se puede corregir una guardia abierta.");
        if (input.endedAt < guard.startedAt)
          throw new Error("La hora de cierre no puede ser anterior al inicio.");
        if (guard.endedAt?.getTime() === input.endedAt.getTime()) return;
        await tx.updateGuard(guard.id, guard.version, {
          startedAt: guard.startedAt,
          endedAt: input.endedAt,
          version: guard.version + 1,
        });
        await tx.appendGuardAudit({
          guardId: guard.id,
          actorUserId: userId,
          action: "end_corrected",
          versionBefore: guard.version,
          versionAfter: guard.version + 1,
          beforeState: toState(guard),
          afterState: { ...toState(guard), endedAt: input.endedAt.toISOString() },
        });
      });
    },
  };
}

const drizzleStore: EfaGuardStore = {
  async transaction(work) {
    return getDatabase().transaction(async (db) => {
      const tx: EfaGuardTransaction = {
        async findActor(userId) {
          const rows = await db
            .select({ isActive: accountAccess.isActive, role: accountRoleGrant.role })
            .from(accountAccess)
            .leftJoin(accountRoleGrant, eq(accountRoleGrant.userId, accountAccess.userId))
            .where(eq(accountAccess.userId, userId));
          if (!rows.length) return null;
          return {
            isActive: rows[0]!.isActive,
            roles: rows.flatMap((row) => (row.role ? [row.role as AccountRole] : [])),
          };
        },
        async listBases(activeOnly) {
          const query = db
            .select({ id: efaBase.id, name: efaBase.name, isActive: efaBase.isActive })
            .from(efaBase);
          return activeOnly
            ? query.where(eq(efaBase.isActive, true)).orderBy(asc(efaBase.name))
            : query.orderBy(asc(efaBase.name));
        },
        async listGuards(ownerUserId) {
          return db
            .select()
            .from(efaGuard)
            .where(eq(efaGuard.ownerUserId, ownerUserId))
            .orderBy(desc(efaGuard.startedAt));
        },
        async findGuard(guardId) {
          const rows = await db.select().from(efaGuard).where(eq(efaGuard.id, guardId)).limit(1);
          return rows[0] ?? null;
        },
        async insertGuard(input) {
          await db.insert(efaGuard).values(input);
        },
        async updateGuard(guardId, expectedVersion, next) {
          const changed = await db
            .update(efaGuard)
            .set({ ...next, updatedAt: sql`now()` })
            .where(and(eq(efaGuard.id, guardId), eq(efaGuard.version, expectedVersion)))
            .returning({ id: efaGuard.id });
          if (!changed.length)
            throw new Error("La guardia cambió; actualiza la lista antes de continuar.");
        },
        async listBaseEvents(guardId) {
          return db
            .select({
              guardId: efaGuardBaseEvent.guardId,
              baseId: efaGuardBaseEvent.baseId,
              baseName: efaBase.name,
              actorUserId: efaGuardBaseEvent.actorUserId,
              sequence: efaGuardBaseEvent.sequence,
              action: efaGuardBaseEvent.action,
              occurredAt: efaGuardBaseEvent.occurredAt,
            })
            .from(efaGuardBaseEvent)
            .innerJoin(efaBase, eq(efaBase.id, efaGuardBaseEvent.baseId))
            .where(eq(efaGuardBaseEvent.guardId, guardId))
            .orderBy(asc(efaGuardBaseEvent.sequence)) as Promise<EfaGuardBaseEvent[]>;
        },
        async appendBaseEvent(input) {
          await db.insert(efaGuardBaseEvent).values(input);
        },
        async appendGuardAudit(input) {
          await db.insert(efaGuardAudit).values(input);
        },
        async markOpenHygienePeriodsNotInformed({ guardId, actorUserId, operationId }) {
          const open = await db
            .select()
            .from(efaMobileHygienePeriod)
            .where(
              and(
                eq(efaMobileHygienePeriod.guardId, guardId),
                isNull(efaMobileHygienePeriod.availableAt),
                isNull(efaMobileHygienePeriod.deletedAt),
                eq(efaMobileHygienePeriod.notInformed, false),
              ),
            )
            .for("update");
          for (const period of open) {
            const version = period.version + 1;
            const changed = await db
              .update(efaMobileHygienePeriod)
              .set({ notInformed: true, version, updatedAt: sql`now()` })
              .where(
                and(
                  eq(efaMobileHygienePeriod.id, period.id),
                  eq(efaMobileHygienePeriod.version, period.version),
                ),
              )
              .returning({ id: efaMobileHygienePeriod.id });
            if (!changed.length)
              throw new Error("La guardia cambió; actualiza la lista antes de continuar.");
            await db.insert(efaMobileHygienePeriodAudit).values({
              periodId: period.id,
              guardId,
              actorUserId,
              operationId,
              action: "not_informed",
              versionBefore: period.version,
              versionAfter: version,
              beforeState: hygieneAuditState(period),
              afterState: hygieneAuditState({ ...period, notInformed: true }),
            });
          }
          return open.length;
        },
        async databaseNow() {
          const result = await db.execute(sql`select now() as now`);
          return result.rows[0]?.["now"];
        },
      };
      return work(tx);
    });
  },
};

export const efaGuards = createEfaGuardsService(drizzleStore);
