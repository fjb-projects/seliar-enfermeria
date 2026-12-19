import { and, asc, between, eq, inArray, sql } from "drizzle-orm";
import { getDatabase } from "../db/index.server";
import {
  accountAccess,
  accountRoleGrant,
  calendarHoliday,
  compensatoryOperation,
  compensatoryPeriod,
  compensatoryRequest,
  compensatoryStaff,
  dailyRoster,
  dailyRosterAudit,
  dailyRosterEntry,
  staffExtraActivity,
  tripDestination,
} from "../db/schema";
import { createCompensatoryBankService } from "./compensatory-bank.server";
import {
  compensatoryDatabaseClock,
  createCompensatoryBankStore,
} from "./compensatory-bank.server.db";
import {
  createDailyRosterService,
  type ActivityRecord,
  type DailyRosterStore,
  type DailyRosterTransaction,
  type DestinationRecord,
  type HolidayRecord,
  type MonthPeriod,
  type RosterEntry,
  type RosterRecord,
} from "./daily-roster.server";

const activityColumns = {
  id: staffExtraActivity.id,
  staffId: staffExtraActivity.staffId,
  date: staffExtraActivity.date,
  kind: staffExtraActivity.kind,
  destinationId: staffExtraActivity.destinationId,
  description: staffExtraActivity.description,
  startMinute: staffExtraActivity.startMinute,
  endMinute: staffExtraActivity.endMinute,
  status: staffExtraActivity.status,
  version: staffExtraActivity.version,
  createdByUserId: staffExtraActivity.createdByUserId,
};
const holidayColumns = {
  id: calendarHoliday.id,
  date: calendarHoliday.date,
  name: calendarHoliday.name,
  kind: calendarHoliday.kind,
};

export function createDailyRosterStore(
  database?: ReturnType<typeof getDatabase>,
): DailyRosterStore {
  return {
    async transaction(work) {
      return (database ?? getDatabase()).transaction(async (db) => {
        async function replaceEntries(roster: RosterRecord) {
          await db.delete(dailyRosterEntry).where(eq(dailyRosterEntry.rosterId, roster.id));
          const rows = (["planned", "worked"] as const).flatMap((stage) =>
            roster[stage].map((entry, position) => ({
              ...entry,
              rosterId: roster.id,
              stage,
              position,
            })),
          );
          if (rows.length) await db.insert(dailyRosterEntry).values(rows);
        }

        const tx: DailyRosterTransaction = {
          async findActor(userId) {
            const rows = await db
              .select({ isActive: accountAccess.isActive, role: accountRoleGrant.role })
              .from(accountAccess)
              .leftJoin(accountRoleGrant, eq(accountRoleGrant.userId, accountAccess.userId))
              .where(eq(accountAccess.userId, userId));
            return rows.length
              ? {
                  isActive: rows[0]!.isActive,
                  isAdmin: rows.some((row) => row.role === "admin"),
                }
              : null;
          },
          async databaseNow() {
            const rows = await db
              .select({ now: compensatoryDatabaseClock })
              .from(accountAccess)
              .limit(1);
            return rows[0]!.now;
          },
          async lock(key) {
            await db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
          },
          async findOperation(actorUserId, operationId) {
            const rows = await db
              .select({
                payloadHash: compensatoryOperation.payloadHash,
                resultId: compensatoryOperation.resultId,
              })
              .from(compensatoryOperation)
              .where(
                and(
                  eq(compensatoryOperation.actorUserId, actorUserId),
                  eq(compensatoryOperation.clientOperationId, operationId),
                ),
              )
              .limit(1);
            return rows[0] ?? null;
          },
          async insertOperation(actorUserId, clientOperationId, action, payloadHash, resultId) {
            await db
              .insert(compensatoryOperation)
              .values({ actorUserId, clientOperationId, action, payloadHash, resultId });
          },
          async insertAudit(audit) {
            await db.insert(dailyRosterAudit).values(audit);
          },
          async listStaff() {
            return db
              .select({
                id: compensatoryStaff.id,
                dni: compensatoryStaff.dni,
                name: compensatoryStaff.name,
                isActive: compensatoryStaff.isActive,
                balanceMinutes: compensatoryStaff.balanceMinutes,
              })
              .from(compensatoryStaff)
              .orderBy(asc(compensatoryStaff.name));
          },
          async listRosters(from, to) {
            const rosters = await db
              .select()
              .from(dailyRoster)
              .where(between(dailyRoster.date, from, to))
              .orderBy(asc(dailyRoster.date));
            if (!rosters.length) return [];
            const entries = await db
              .select()
              .from(dailyRosterEntry)
              .where(
                inArray(
                  dailyRosterEntry.rosterId,
                  rosters.map((roster) => roster.id),
                ),
              )
              .orderBy(asc(dailyRosterEntry.position));
            const stage = (rosterId: string, name: string) =>
              entries
                .filter((entry) => entry.rosterId === rosterId && entry.stage === name)
                .map(
                  ({ staffId, kind, unit, startMinute, endMinute, note }) =>
                    ({ staffId, kind, unit, startMinute, endMinute, note }) as RosterEntry,
                );
            return rosters.map(
              (roster) =>
                ({
                  ...roster,
                  planned: stage(roster.id, "planned"),
                  worked: stage(roster.id, "worked"),
                }) as RosterRecord,
            );
          },
          async firstRosterDate() {
            const rows = await db
              .select({ date: dailyRoster.date })
              .from(dailyRoster)
              .orderBy(asc(dailyRoster.date))
              .limit(1);
            return rows[0]?.date ?? null;
          },
          async insertRoster(roster) {
            const { planned: _planned, worked: _worked, ...row } = roster;
            await db.insert(dailyRoster).values(row);
            await replaceEntries(roster);
          },
          async updateRoster(roster) {
            const { id, status, version } = roster;
            const { plannedByUserId, plannedAt, confirmedByUserId, confirmedAt } = roster;
            const rows = await db
              .update(dailyRoster)
              .set({
                status,
                version,
                plannedByUserId,
                plannedAt,
                confirmedByUserId,
                confirmedAt,
              })
              .where(and(eq(dailyRoster.id, id), eq(dailyRoster.version, version - 1)))
              .returning({ id: dailyRoster.id });
            if (!rows.length) throw new Error("El parte cambió; actualizá la página.");
            await replaceEntries(roster);
          },
          async listActivities(from, to) {
            return (await db
              .select(activityColumns)
              .from(staffExtraActivity)
              .where(between(staffExtraActivity.date, from, to))
              .orderBy(
                asc(staffExtraActivity.date),
                asc(staffExtraActivity.createdAt),
              )) as ActivityRecord[];
          },
          async findActivity(id) {
            const rows = await db
              .select(activityColumns)
              .from(staffExtraActivity)
              .where(eq(staffExtraActivity.id, id))
              .limit(1);
            return (rows[0] as ActivityRecord | undefined) ?? null;
          },
          async insertActivity(activity) {
            await db.insert(staffExtraActivity).values(activity);
          },
          async updateActivity({ id, createdByUserId: _createdByUserId, ...changes }) {
            const rows = await db
              .update(staffExtraActivity)
              .set({ ...changes, updatedAt: sql`now()` })
              .where(
                and(
                  eq(staffExtraActivity.id, id),
                  eq(staffExtraActivity.version, changes.version - 1),
                ),
              )
              .returning({ id: staffExtraActivity.id });
            if (!rows.length) throw new Error("El viaje o evento cambió; actualizá la página.");
          },
          async listDestinations() {
            return (await db
              .select({
                id: tripDestination.id,
                name: tripDestination.name,
                normalizedName: tripDestination.normalizedName,
                distanceKm: tripDestination.distanceKm,
                version: tripDestination.version,
              })
              .from(tripDestination)
              .orderBy(asc(tripDestination.name))) as DestinationRecord[];
          },
          async insertDestination(destination) {
            await db.insert(tripDestination).values(destination);
          },
          async updateDestination({ id, ...changes }) {
            const rows = await db
              .update(tripDestination)
              .set({ ...changes, updatedAt: sql`now()` })
              .where(
                and(eq(tripDestination.id, id), eq(tripDestination.version, changes.version - 1)),
              )
              .returning({ id: tripDestination.id });
            if (!rows.length) throw new Error("El destino cambió; actualizá la página.");
          },
          async listHolidays(from, to) {
            return (await db
              .select(holidayColumns)
              .from(calendarHoliday)
              .where(between(calendarHoliday.date, from, to))
              .orderBy(asc(calendarHoliday.date))) as HolidayRecord[];
          },
          async findHoliday(id) {
            const rows = await db
              .select(holidayColumns)
              .from(calendarHoliday)
              .where(eq(calendarHoliday.id, id))
              .for("update")
              .limit(1);
            return (rows[0] as HolidayRecord | undefined) ?? null;
          },
          async insertHoliday(holiday) {
            await db.insert(calendarHoliday).values(holiday);
          },
          async deleteHoliday(id) {
            await db.delete(calendarHoliday).where(eq(calendarHoliday.id, id));
          },
          async listApprovedCompensatories(from, to) {
            return (await db
              .select({
                staffId: compensatoryRequest.staffId,
                date: compensatoryRequest.requestedDate,
              })
              .from(compensatoryRequest)
              .where(
                and(
                  inArray(compensatoryRequest.phase, ["approved", "consumed"]),
                  between(compensatoryRequest.requestedDate, from, to),
                ),
              )
              .orderBy(asc(compensatoryRequest.requestedDate))) as {
              staffId: string;
              date: string;
            }[];
          },
          async listMonthPeriods(year, month) {
            return (await db
              .select({
                id: compensatoryPeriod.id,
                staffId: compensatoryPeriod.staffId,
                origin: compensatoryPeriod.origin,
                generatedMinutes: compensatoryPeriod.generatedMinutes,
                externalTakenMinutes: compensatoryPeriod.externalTakenMinutes,
              })
              .from(compensatoryPeriod)
              .where(
                and(
                  eq(compensatoryPeriod.year, year),
                  eq(compensatoryPeriod.month, month),
                  eq(compensatoryPeriod.status, "active"),
                ),
              )) as MonthPeriod[];
          },
          async listClosedMonths() {
            return (await db
              .select({
                staffId: compensatoryPeriod.staffId,
                year: compensatoryPeriod.year,
                month: compensatoryPeriod.month,
              })
              .from(compensatoryPeriod)
              .where(
                and(
                  eq(compensatoryPeriod.origin, "daily_roster"),
                  eq(compensatoryPeriod.status, "active"),
                ),
              )) as { staffId: string; year: number; month: number }[];
          },
          async recordPeriod(userId, period) {
            // The bank opens its own transaction: here it becomes a savepoint of this one.
            const bank = createCompensatoryBankService(
              createCompensatoryBankStore(db as unknown as ReturnType<typeof getDatabase>),
            );
            return bank.recordCompensatoryPeriod(userId, period);
          },
        };
        return work(tx);
      });
    },
  };
}

export const dailyRosterService = createDailyRosterService(createDailyRosterStore());
