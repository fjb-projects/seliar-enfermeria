import { and, eq, gte, isNull, or, sql } from "drizzle-orm";
import { getDatabase } from "../db/index.server";
import { compensatoryRequest, shiftChangeRequest } from "../db/schema";
import type { PendingDecisions } from "./coordination-pending";

const serviceDay = sql`to_char(clock_timestamp() at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD')`;
const total = sql<number>`count(*)`;

/** Same rule as both "Pendientes" lists: undecided and not past its date. */
export async function countPendingDecisions(): Promise<PendingDecisions> {
  const db = getDatabase();
  const [compensatory, shiftChanges] = await Promise.all([
    db
      .select({ total })
      .from(compensatoryRequest)
      .where(
        and(
          eq(compensatoryRequest.phase, "pending"),
          or(
            isNull(compensatoryRequest.requestedDate),
            gte(compensatoryRequest.requestedDate, serviceDay),
          ),
        ),
      ),
    db
      .select({ total })
      .from(shiftChangeRequest)
      .where(
        and(eq(shiftChangeRequest.phase, "pending"), gte(shiftChangeRequest.guardDate, serviceDay)),
      ),
  ]);
  return {
    compensatorios: Number(compensatory[0]?.total ?? 0),
    "cambios-guardia": Number(shiftChanges[0]?.total ?? 0),
  };
}
