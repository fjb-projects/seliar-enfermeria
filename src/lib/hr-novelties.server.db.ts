import { and, asc, count, desc, eq, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import { getDatabase } from "../db/index.server";
import {
  accountAccess,
  accountRoleGrant,
  compensatoryStaff,
  hrMotive,
  hrNovelty,
  hrNoveltyAudit,
  hrReport,
  hrReportEvent,
  user,
} from "../db/schema";
import { getArgentinaToday } from "./compensatory-hours-workflow";
import type { HrNovelty, HrReportEvent, StaffHrNovelty } from "./hr-novelties";
import {
  createHrNoveltiesService,
  type HrNoveltiesStore,
  type StoredNovelty,
  type StoredReport,
} from "./hr-novelties.server";

const values = {
  staffId: hrNovelty.staffId,
  motiveKey: hrNovelty.motiveKey,
  motiveName: hrNovelty.motiveName,
  article: hrNovelty.article,
  clause: hrNovelty.clause,
  startDate: hrNovelty.startDate,
  endDate: hrNovelty.endDate,
  note: hrNovelty.note,
  presentFrom: hrNovelty.presentFrom,
  inReport: hrNovelty.inReport,
};
const noveltyColumns = {
  ...values,
  id: hrNovelty.id,
  version: hrNovelty.version,
  staffName: compensatoryStaff.name,
  dni: compensatoryStaff.dni,
};
const storedColumns = {
  ...values,
  id: hrNovelty.id,
  version: hrNovelty.version,
  reportId: hrNovelty.reportId,
  voided: sql<boolean>`${hrNovelty.voidedAt} is not null`,
};
const motiveColumns = {
  id: hrMotive.id,
  name: hrMotive.name,
  article: hrMotive.article,
  clause: hrMotive.clause,
};
const reportColumns = {
  id: hrReport.id,
  date: hrReport.date,
  status: hrReport.status,
  snapshot: hrReport.snapshot,
};
const toMotive = ({
  id,
  ...motive
}: Omit<typeof hrMotive.$inferSelect, "matchKey" | "createdByUserId" | "createdAt">) => ({
  ...motive,
  key: `custom:${id}`,
});

export function createHrNoveltiesStore(
  database?: ReturnType<typeof getDatabase>,
): HrNoveltiesStore {
  return {
    transaction(work) {
      return (database ?? getDatabase()).transaction(async (db) => {
        async function eventsOf(ids: string[]) {
          const groups = new Map<string, HrReportEvent[]>(ids.map((id) => [id, []]));
          if (!ids.length) return groups;
          const rows = await db
            .select()
            .from(hrReportEvent)
            .where(inArray(hrReportEvent.reportId, ids))
            .orderBy(asc(hrReportEvent.occurredAt));
          for (const { id, reportId, action, actorName, occurredAt } of rows)
            groups
              .get(reportId)
              ?.push({ id, action: action as HrReportEvent["action"], actorName, occurredAt });
          return groups;
        }

        return work({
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
          async staffExists(staffId) {
            const rows = await db
              .select({ id: compensatoryStaff.id })
              .from(compensatoryStaff)
              .where(eq(compensatoryStaff.id, staffId))
              .limit(1);
            return rows.length > 0;
          },
          async listMotives() {
            const rows = await db.select(motiveColumns).from(hrMotive).orderBy(asc(hrMotive.name));
            return rows.map(toMotive);
          },
          async insertMotive(motive, actor) {
            await db
              .insert(hrMotive)
              .values({ ...motive, createdByUserId: actor.userId })
              .onConflictDoNothing({ target: hrMotive.matchKey });
            const rows = await db
              .select(motiveColumns)
              .from(hrMotive)
              .where(eq(hrMotive.matchKey, motive.matchKey))
              .limit(1);
            return toMotive(rows[0]!);
          },
          async listUsedMotives(since) {
            const rows = await db
              .select({ key: hrNovelty.motiveKey })
              .from(hrNovelty)
              .where(and(isNull(hrNovelty.voidedAt), gte(hrNovelty.startDate, since)))
              .groupBy(hrNovelty.motiveKey)
              .orderBy(desc(count()), asc(hrNovelty.motiveKey))
              .limit(10);
            return rows.map(({ key }) => key);
          },
          async listOpenNovelties(lock) {
            const query = db
              .select(noveltyColumns)
              .from(hrNovelty)
              .innerJoin(compensatoryStaff, eq(compensatoryStaff.id, hrNovelty.staffId))
              .where(and(isNull(hrNovelty.reportId), isNull(hrNovelty.voidedAt)))
              .orderBy(asc(hrNovelty.startDate), asc(compensatoryStaff.name), asc(hrNovelty.id));
            const rows = await (lock ? query.for("update", { of: hrNovelty }) : query);
            return rows satisfies HrNovelty[];
          },
          async listStaffNovelties(staffId) {
            const rows = await db
              .select({
                ...noveltyColumns,
                reportDate: hrReport.date,
                createdByName: hrNovelty.createdByName,
                voidedByName: hrNovelty.voidedByName,
                voidReason: hrNovelty.voidReason,
              })
              .from(hrNovelty)
              .innerJoin(compensatoryStaff, eq(compensatoryStaff.id, hrNovelty.staffId))
              .leftJoin(hrReport, eq(hrReport.id, hrNovelty.reportId))
              .where(eq(hrNovelty.staffId, staffId))
              .orderBy(desc(hrNovelty.startDate), desc(hrNovelty.createdAt));
            return rows satisfies StaffHrNovelty[];
          },
          async listNoveltyDays(since) {
            return db
              .select({
                startDate: hrNovelty.startDate,
                reportDate: hrReport.date,
                inReport: hrNovelty.inReport,
              })
              .from(hrNovelty)
              .leftJoin(hrReport, eq(hrReport.id, hrNovelty.reportId))
              .where(and(isNull(hrNovelty.voidedAt), gte(hrNovelty.startDate, since)));
          },
          async findNovelty(id) {
            const rows = await db
              .select(storedColumns)
              .from(hrNovelty)
              .where(eq(hrNovelty.id, id))
              .for("update");
            return (rows[0] satisfies StoredNovelty | undefined) ?? null;
          },
          async findNoveltyOperation(clientOperationId) {
            const rows = await db
              .select(storedColumns)
              .from(hrNovelty)
              .where(eq(hrNovelty.clientOperationId, clientOperationId));
            return rows[0] ?? null;
          },
          async hasSameAbsence(novelty, exceptId) {
            const rows = await db
              .select({ id: hrNovelty.id })
              .from(hrNovelty)
              .where(
                and(
                  eq(hrNovelty.staffId, novelty.staffId),
                  eq(hrNovelty.motiveKey, novelty.motiveKey),
                  eq(hrNovelty.startDate, novelty.startDate),
                  isNull(hrNovelty.voidedAt),
                  exceptId ? ne(hrNovelty.id, exceptId) : undefined,
                ),
              )
              .limit(1);
            return rows.length > 0;
          },
          async insertNovelty(clientOperationId, novelty, actor) {
            const rows = await db
              .insert(hrNovelty)
              .values({
                ...novelty,
                clientOperationId,
                createdByUserId: actor.userId,
                createdByName: actor.name,
              })
              .returning({ id: hrNovelty.id });
            return rows[0]!.id;
          },
          async updateNovelty(id, version, novelty) {
            await db
              .update(hrNovelty)
              .set({ ...novelty, version })
              .where(eq(hrNovelty.id, id));
          },
          async voidNovelty(id, version, voidReason, actor) {
            await db
              .update(hrNovelty)
              .set({ version, voidReason, voidedByName: actor.name, voidedAt: sql`now()` })
              .where(eq(hrNovelty.id, id));
          },
          async audit(entry) {
            await db.insert(hrNoveltyAudit).values(entry);
          },
          async listReports(limit) {
            const rows = await db
              .select(reportColumns)
              .from(hrReport)
              .orderBy(desc(hrReport.date))
              .limit(limit);
            const events = await eventsOf(rows.map(({ id }) => id));
            return rows.map((row) => ({ ...(row as StoredReport), events: events.get(row.id)! }));
          },
          async findReport(date) {
            const rows = await db
              .select(reportColumns)
              .from(hrReport)
              .where(eq(hrReport.date, date))
              .for("update");
            const row = rows[0] as StoredReport | undefined;
            return row ? { ...row, events: (await eventsOf([row.id])).get(row.id)! } : null;
          },
          async latestSentDate() {
            const rows = await db
              .select({ date: hrReport.date })
              .from(hrReport)
              .where(eq(hrReport.status, "sent"))
              .orderBy(desc(hrReport.date))
              .limit(1);
            return rows[0]?.date ?? null;
          },
          async saveSnapshot(snapshot) {
            const rows = await db
              .insert(hrReport)
              .values({ date: snapshot.date, snapshot })
              .onConflictDoUpdate({
                target: hrReport.date,
                set: { snapshot },
                // Two first downloads at once must not touch a report sent in between.
                setWhere: eq(hrReport.status, "pending"),
              })
              .returning({ id: hrReport.id });
            if (!rows[0])
              throw new Error("Este parte ya se marcó como enviado. Actualiza la página.");
            return rows[0].id;
          },
          async setReportStatus(id, status) {
            await db.update(hrReport).set({ status }).where(eq(hrReport.id, id));
          },
          async addReportEvent(reportId, action, actor) {
            await db
              .insert(hrReportEvent)
              .values({ reportId, action, actorUserId: actor.userId, actorName: actor.name });
          },
          async assignNovelties(ids, reportId) {
            await db.update(hrNovelty).set({ reportId }).where(inArray(hrNovelty.id, ids));
          },
          async releaseNovelties(reportId) {
            await db
              .update(hrNovelty)
              .set({ reportId: null })
              .where(eq(hrNovelty.reportId, reportId));
          },
        });
      });
    },
  };
}

export const hrNovelties = createHrNoveltiesService(createHrNoveltiesStore(), getArgentinaToday);
