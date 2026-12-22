import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDatabase } from "../db/index.server";
import {
  accountAccess,
  accountRoleGrant,
  compensatoryOperation,
  compensatoryStaff,
  shiftChangeNotification,
  shiftChangeNotificationAttempt,
  shiftChangeRequest,
  shiftChangeRequestAudit,
  user,
} from "../db/schema";
import { createCompensatoryNotificationService } from "./compensatory-notification.server";
import {
  compensatoryDatabaseClock,
  createNotificationStore,
} from "./compensatory-notification.server.db";
import { createRequestEmailPromotionService } from "./compensatory-request-email.server";
import { createRequestEmailPromotionStore } from "./compensatory-request-email.server.db";
import { sendResolutionEmail } from "./compensatory-resend.server";
import {
  createShiftChangeService,
  type ShiftChangeAudit,
  type ShiftChangeRequest,
  type ShiftChangeStore,
} from "./shift-change-lifecycle.server";
import {
  createPublicShiftChangeService,
  type PublicShiftChangeStore,
} from "./shift-change-public.server";

type Database = Parameters<Parameters<ReturnType<typeof getDatabase>["transaction"]>[0]>[0];

async function serviceDay(db: Database) {
  const rows = await db
    .select({
      day: sql<string>`to_char(clock_timestamp() at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD')`,
    })
    .from(user)
    .limit(1);
  if (!rows.length) throw new Error("No se pudo validar el día de servicio.");
  return rows[0]!.day;
}

async function advisoryLock(db: Database, key: string) {
  await db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
}

const publicStore: PublicShiftChangeStore = {
  transaction: (work) =>
    getDatabase().transaction((db) =>
      work({
        listActiveStaff: () =>
          db
            .select({
              id: compensatoryStaff.id,
              name: compensatoryStaff.name,
              email: compensatoryStaff.email,
              isActive: compensatoryStaff.isActive,
              operationalRole: compensatoryStaff.operationalRole,
              operationalStatus: compensatoryStaff.operationalStatus,
            })
            .from(compensatoryStaff)
            .where(eq(compensatoryStaff.isActive, true)),
        serviceDay: () => serviceDay(db),
        lockOperation: (id) => advisoryLock(db, `shift-change-public-operation:${id}`),
        async findOperation(id) {
          const rows = await db
            .select({ clientPayloadHash: shiftChangeRequest.clientPayloadHash })
            .from(shiftChangeRequest)
            .where(eq(shiftChangeRequest.clientOperationId, id))
            .limit(1);
          return rows[0] ?? null;
        },
        async insertRequest(input) {
          await db.insert(shiftChangeRequest).values(input);
        },
      }),
    ),
};

const staffColumns = {
  id: compensatoryStaff.id,
  name: compensatoryStaff.name,
  email: compensatoryStaff.email,
  isActive: compensatoryStaff.isActive,
  version: compensatoryStaff.version,
};
const requestColumns = {
  id: shiftChangeRequest.id,
  requesterStaffId: shiftChangeRequest.requesterStaffId,
  requesterName: shiftChangeRequest.requesterName,
  requesterMobile: shiftChangeRequest.requesterMobile,
  requesterEmail: shiftChangeRequest.requesterEmail,
  counterpartStaffId: shiftChangeRequest.counterpartStaffId,
  counterpartName: shiftChangeRequest.counterpartName,
  counterpartMobile: shiftChangeRequest.counterpartMobile,
  coverage: shiftChangeRequest.coverage,
  guardDate: shiftChangeRequest.guardDate,
  returnDate: shiftChangeRequest.returnDate,
  partialStart: shiftChangeRequest.partialStart,
  partialEnd: shiftChangeRequest.partialEnd,
  note: shiftChangeRequest.note,
  phase: shiftChangeRequest.phase,
  version: shiftChangeRequest.version,
  decisionAt: shiftChangeRequest.decisionAt,
  decisionByUserId: shiftChangeRequest.decisionByUserId,
  decisionReason: shiftChangeRequest.decisionReason,
  cancelledAt: shiftChangeRequest.cancelledAt,
  cancellationByUserId: shiftChangeRequest.cancellationByUserId,
  cancellationReason: shiftChangeRequest.cancellationReason,
  createdAt: shiftChangeRequest.createdAt,
};

const coordinationStore: ShiftChangeStore = {
  transaction: (work) =>
    getDatabase().transaction((db) =>
      work({
        async findActor(userId) {
          const rows = await db
            .select({
              isActive: accountAccess.isActive,
              role: accountRoleGrant.role,
              name: user.name,
            })
            .from(accountAccess)
            .innerJoin(user, eq(user.id, accountAccess.userId))
            .leftJoin(accountRoleGrant, eq(accountRoleGrant.userId, accountAccess.userId))
            .where(eq(accountAccess.userId, userId));
          return rows.length
            ? {
                isActive: rows[0]!.isActive,
                isAdmin: rows.some((row) => row.role === "admin"),
                name: rows[0]!.name,
              }
            : null;
        },
        listStaff: () =>
          db.select(staffColumns).from(compensatoryStaff).orderBy(asc(compensatoryStaff.name)),
        async listRequests() {
          return (await db
            .select(requestColumns)
            .from(shiftChangeRequest)
            .orderBy(
              desc(shiftChangeRequest.createdAt),
              asc(shiftChangeRequest.id),
            )) as ShiftChangeRequest[];
        },
        async listAudits() {
          return (await db
            .select()
            .from(shiftChangeRequestAudit)
            .orderBy(asc(shiftChangeRequestAudit.occurredAt))) as ShiftChangeAudit[];
        },
        async findStaff(staffId) {
          const rows = await db
            .select(staffColumns)
            .from(compensatoryStaff)
            .where(eq(compensatoryStaff.id, staffId))
            .limit(1);
          return rows[0] ?? null;
        },
        async lockRequest(requestId) {
          const rows = await db
            .select(requestColumns)
            .from(shiftChangeRequest)
            .where(eq(shiftChangeRequest.id, requestId))
            .for("update")
            .limit(1);
          return (rows[0] as ShiftChangeRequest | undefined) ?? null;
        },
        async updateRequest(requestId, expectedVersion, changes) {
          const rows = await db
            .update(shiftChangeRequest)
            .set(changes)
            .where(
              and(
                eq(shiftChangeRequest.id, requestId),
                eq(shiftChangeRequest.version, expectedVersion),
              ),
            )
            .returning({ id: shiftChangeRequest.id });
          if (!rows.length) throw new Error("La solicitud cambió; actualiza la lista.");
        },
        async insertAudit(audit) {
          await db.insert(shiftChangeRequestAudit).values(audit);
        },
        async insertNotice(notice) {
          await db.insert(shiftChangeNotification).values(notice);
        },
        lockOperation: (actorUserId, operationId) =>
          advisoryLock(db, `shift-change-operation:${actorUserId}:${operationId}`),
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
        async databaseNow() {
          const rows = await db.select({ now: compensatoryDatabaseClock }).from(user).limit(1);
          if (!rows.length) throw new Error("No se pudo leer el reloj de la base de datos.");
          return rows[0]!.now;
        },
        serviceDay: () => serviceDay(db),
      }),
    ),
};

export const publicShiftChangeRequests = createPublicShiftChangeService(publicStore);
export const shiftChangeLifecycle = createShiftChangeService(coordinationStore);

// The tables differ only in name and in accepting the "counterpart" recipient; a schema test
// keeps their columns identical.
export const shiftChangeNotifications = createCompensatoryNotificationService(
  createNotificationStore({
    notice: shiftChangeNotification,
    attempt: shiftChangeNotificationAttempt,
  } as unknown as Parameters<typeof createNotificationStore>[0]),
);

export const shiftChangeRequestEmail = createRequestEmailPromotionService(
  createRequestEmailPromotionStore(async (db, requestId) => {
    const rows = await db
      .select({
        id: shiftChangeRequest.id,
        staffId: shiftChangeRequest.requesterStaffId,
        requesterEmail: shiftChangeRequest.requesterEmail,
      })
      .from(shiftChangeRequest)
      .where(eq(shiftChangeRequest.id, requestId))
      .limit(1);
    return rows[0] ? { ...rows[0], submissionSource: "public" } : null;
  }),
);

export const sendReviewedShiftChangeEmail = (
  input: Omit<Parameters<typeof sendResolutionEmail>[0], "fetcher">,
) =>
  sendResolutionEmail({
    ...input,
    content: { ...input.content, heading: "RESOLUCIÓN DE CAMBIO DE GUARDIA" },
    fetcher: fetch,
  });
