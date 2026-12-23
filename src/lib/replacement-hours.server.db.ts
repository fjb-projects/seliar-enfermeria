import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { getDatabase } from "../db/index.server";
import {
  accountAccess,
  accountRoleGrant,
  compensatoryStaff,
  dailyRoster,
  dailyRosterEntry,
  replacementHoursEntry,
  user,
} from "../db/schema";
import type { ReplacementEntry, ReplacementRosterEntry } from "./replacement-hours";
import {
  createReplacementHoursService,
  type NewReplacementEntry,
  type ReplacementHoursStore,
} from "./replacement-hours.server";

export function createReplacementHoursStore(
  database?: ReturnType<typeof getDatabase>,
): ReplacementHoursStore {
  return {
    transaction(work) {
      return (database ?? getDatabase()).transaction(async (db) =>
        work({
          async findAdministrator(userId) {
            const rows = await db
              .select({ name: user.name })
              .from(accountAccess)
              .innerJoin(accountRoleGrant, eq(accountRoleGrant.userId, accountAccess.userId))
              .innerJoin(user, eq(user.id, accountAccess.userId))
              .where(
                and(
                  eq(accountAccess.userId, userId),
                  eq(accountAccess.isActive, true),
                  eq(accountRoleGrant.role, "admin"),
                ),
              )
              .limit(1);
            return rows[0] ?? null;
          },
          async findStaff(staffId) {
            const rows = await db
              .select({ employmentStatus: compensatoryStaff.employmentStatus })
              .from(compensatoryStaff)
              .where(eq(compensatoryStaff.id, staffId))
              .limit(1);
            return rows[0] ?? null;
          },
          async listEntries(staffId) {
            const rows = await db
              .select({
                id: replacementHoursEntry.id,
                staffId: replacementHoursEntry.staffId,
                kind: replacementHoursEntry.kind,
                date: replacementHoursEntry.date,
                detail: replacementHoursEntry.detail,
                minutes: replacementHoursEntry.minutes,
                createdByName: replacementHoursEntry.createdByName,
                createdAt: replacementHoursEntry.createdAt,
                voidedAt: replacementHoursEntry.voidedAt,
                voidedByName: replacementHoursEntry.voidedByName,
                voidReason: replacementHoursEntry.voidReason,
              })
              .from(replacementHoursEntry)
              .where(staffId ? eq(replacementHoursEntry.staffId, staffId) : undefined)
              .orderBy(desc(replacementHoursEntry.date), desc(replacementHoursEntry.createdAt));
            return rows as ReplacementEntry[];
          },
          async listRosterEntries(staffId) {
            const rows = await db
              .select({
                staffId: dailyRosterEntry.staffId,
                status: dailyRoster.status,
                date: dailyRoster.date,
                kind: dailyRosterEntry.kind,
                unit: dailyRosterEntry.unit,
                startMinute: dailyRosterEntry.startMinute,
                endMinute: dailyRosterEntry.endMinute,
              })
              .from(dailyRosterEntry)
              .innerJoin(dailyRoster, eq(dailyRoster.id, dailyRosterEntry.rosterId))
              .where(
                and(
                  staffId ? eq(dailyRosterEntry.staffId, staffId) : undefined,
                  inArray(dailyRosterEntry.kind, ["guard", "floating"]),
                  or(
                    and(eq(dailyRoster.status, "confirmed"), eq(dailyRosterEntry.stage, "worked")),
                    and(eq(dailyRoster.status, "planned"), eq(dailyRosterEntry.stage, "planned")),
                  ),
                ),
              )
              .orderBy(asc(dailyRoster.date), asc(dailyRosterEntry.position));
            return rows as ReplacementRosterEntry[];
          },
          async findOperation(clientOperationId) {
            const rows = await db
              .select({
                clientOperationId: replacementHoursEntry.clientOperationId,
                staffId: replacementHoursEntry.staffId,
                kind: replacementHoursEntry.kind,
                date: replacementHoursEntry.date,
                detail: replacementHoursEntry.detail,
                minutes: replacementHoursEntry.minutes,
              })
              .from(replacementHoursEntry)
              .where(eq(replacementHoursEntry.clientOperationId, clientOperationId))
              .limit(1);
            return (rows[0] as NewReplacementEntry | undefined) ?? null;
          },
          async insertEntry(entry) {
            const rows = await db
              .insert(replacementHoursEntry)
              .values(entry)
              .onConflictDoNothing({ target: replacementHoursEntry.clientOperationId })
              .returning({ id: replacementHoursEntry.id });
            return rows.length > 0;
          },
          async voidEntry(id, by) {
            const rows = await db
              .update(replacementHoursEntry)
              .set({ ...by, voidedAt: sql`now()` })
              .where(and(eq(replacementHoursEntry.id, id), isNull(replacementHoursEntry.voidedAt)))
              .returning({ id: replacementHoursEntry.id });
            return rows.length > 0;
          },
        }),
      );
    },
  };
}

export const replacementHours = createReplacementHoursService(createReplacementHoursStore());
