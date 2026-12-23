import { isReplacement } from "./compensatory-revista";
import {
  computeReplacementHours,
  type ReplacementEntry,
  type ReplacementHours,
  type ReplacementRosterEntry,
  type ReplacementSummary,
} from "./replacement-hours";

export type NewReplacementEntry = {
  clientOperationId: string;
  staffId: string;
  kind: ReplacementEntry["kind"];
  date: string;
  detail: string;
  minutes: number;
};
export type ReplacementAgentView = ReplacementHours & { entries: ReplacementEntry[] };

export type ReplacementHoursTransaction = {
  /** Name of an active administrator, or null for anyone else. */
  findAdministrator(userId: string): Promise<{ name: string } | null>;
  findStaff(staffId: string): Promise<{ employmentStatus: string | null } | null>;
  /** Newest first; every agent when no id is given. */
  listEntries(staffId?: string): Promise<ReplacementEntry[]>;
  /** What was worked in confirmed rosters and what is planned in the others. */
  listRosterEntries(staffId?: string): Promise<ReplacementRosterEntry[]>;
  findOperation(clientOperationId: string): Promise<NewReplacementEntry | null>;
  /** False when the operation was already saved. */
  insertEntry(
    entry: NewReplacementEntry & { createdByUserId: string; createdByName: string },
  ): Promise<boolean>;
  /** False when the entry does not exist or was already voided. */
  voidEntry(
    id: string,
    by: { voidedByUserId: string; voidedByName: string; voidReason: string },
  ): Promise<boolean>;
};
export type ReplacementHoursStore = {
  transaction<T>(work: (tx: ReplacementHoursTransaction) => Promise<T>): Promise<T>;
};

function groupByStaff<T extends { staffId: string }>(items: T[]) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(item.staffId);
    if (group) group.push(item);
    else groups.set(item.staffId, [item]);
  }
  return groups;
}

export function createReplacementHoursService(store: ReplacementHoursStore) {
  function run<T>(
    userId: string,
    work: (tx: ReplacementHoursTransaction, actor: { name: string }) => Promise<T>,
  ) {
    return store.transaction(async (tx) => {
      const actor = await tx.findAdministrator(userId);
      if (!actor) throw new Error("Se requiere administración vigente.");
      return work(tx, actor);
    });
  }

  return {
    /** Balance and last guard by agent id, for everyone with hours or guards. */
    overview(userId: string): Promise<Record<string, ReplacementSummary>> {
      return run(userId, async (tx) => {
        const entries = groupByStaff(await tx.listEntries());
        const roster = groupByStaff(await tx.listRosterEntries());
        return Object.fromEntries(
          [...new Set([...entries.keys(), ...roster.keys()])].map((staffId) => {
            const { balanceMinutes, lastGuardDate } = computeReplacementHours(
              entries.get(staffId) ?? [],
              roster.get(staffId) ?? [],
            );
            return [staffId, { balanceMinutes, lastGuardDate }];
          }),
        );
      });
    },

    agent(userId: string, { staffId }: { staffId: string }): Promise<ReplacementAgentView> {
      return run(userId, async (tx) => {
        const entries = await tx.listEntries(staffId);
        return {
          entries,
          ...computeReplacementHours(entries, await tx.listRosterEntries(staffId)),
        };
      });
    },

    add(userId: string, input: NewReplacementEntry): Promise<void> {
      return run(userId, async (tx, actor) => {
        if (!input.minutes || (input.kind === "causal" && input.minutes < 0))
          throw new Error("La cantidad de horas no es válida.");
        const staff = await tx.findStaff(input.staffId);
        if (!staff) throw new Error("No se encontró el agente.");
        if (!isReplacement(staff.employmentStatus))
          throw new Error("Solo se cargan horas a los reemplazantes.");
        const saved = await tx.insertEntry({
          ...input,
          createdByUserId: userId,
          createdByName: actor.name,
        });
        if (saved) return;
        // A retry of the same load is fine; the same key with other data is not.
        const prior = await tx.findOperation(input.clientOperationId);
        const keys = ["staffId", "kind", "date", "detail", "minutes"] as const;
        if (!prior || keys.some((key) => prior[key] !== input[key]))
          throw new Error("La clave de operación ya fue usada con otros datos.");
      });
    },

    void(userId: string, { id, reason }: { id: string; reason: string }): Promise<void> {
      return run(userId, async (tx, actor) => {
        const voided = await tx.voidEntry(id, {
          voidedByUserId: userId,
          voidedByName: actor.name,
          voidReason: reason,
        });
        if (!voided) throw new Error("El registro no existe o ya estaba anulado.");
      });
    },
  };
}
