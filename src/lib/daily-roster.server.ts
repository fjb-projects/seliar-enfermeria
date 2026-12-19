import { createHash } from "node:crypto";
import {
  computeMonthlyLedger,
  type AgentLedger,
  type LedgerActivity,
  type LedgerEntry,
  type RosterEntryKind,
} from "./compensatory-daily-ledger";
import { buildRosterNotices, type RosterNotice } from "./daily-roster-notices";
import { addOperationalDays, getOperationalDate } from "./efa-staffing-plan.date";

export type RosterEntry = {
  staffId: string;
  kind: RosterEntryKind;
  unit: string | null;
  startMinute: number | null;
  endMinute: number | null;
  note: string | null;
};
export type RosterRecord = {
  id: string;
  date: string;
  status: "planned" | "confirmed";
  version: number;
  plannedByUserId: string;
  plannedAt: Date;
  confirmedByUserId: string | null;
  confirmedAt: Date | null;
  planned: RosterEntry[];
  worked: RosterEntry[];
};
export type ActivityFields = {
  staffId: string;
  date: string;
  kind: "trip" | "event";
  destinationId: string | null;
  description: string | null;
  startMinute: number | null;
  endMinute: number | null;
};
export type ActivityRecord = ActivityFields & {
  id: string;
  status: "active" | "void";
  version: number;
  createdByUserId: string;
};
export type DestinationRecord = {
  id: string;
  name: string;
  normalizedName: string;
  distanceKm: number;
  version: number;
};
export type HolidayRecord = {
  id: string;
  date: string;
  name: string;
  kind: "holiday" | "non_working";
};
export type ApprovedCompensatory = { staffId: string; date: string };
export type RosterStaff = { id: string; dni: string; name: string; isActive: boolean };
export type RosterAuditRecord = {
  id: string;
  entity: "roster" | "activity" | "destination" | "holiday";
  entityId: string;
  action: "planned" | "confirmed" | "corrected" | "created" | "updated" | "voided" | "removed";
  actorUserId: string;
  operationId: string;
  reason: string | null;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
};

export interface DailyRosterTransaction {
  findActor(userId: string): Promise<{ isActive: boolean; isAdmin: boolean } | null>;
  databaseNow(): Promise<Date>;
  /** Serializes writers of one key until the transaction ends. */
  lock(key: string): Promise<void>;
  findOperation(
    actorUserId: string,
    operationId: string,
  ): Promise<{ payloadHash: string; resultId: string } | null>;
  insertOperation(
    actorUserId: string,
    operationId: string,
    action: string,
    payloadHash: string,
    resultId: string,
  ): Promise<void>;
  insertAudit(audit: RosterAuditRecord): Promise<void>;
  listStaff(): Promise<RosterStaff[]>;
  listRosters(from: string, to: string): Promise<RosterRecord[]>;
  /** Date of the first roster ever loaded, or null when the roster is not in use yet. */
  firstRosterDate(): Promise<string | null>;
  insertRoster(roster: RosterRecord): Promise<void>;
  updateRoster(roster: RosterRecord): Promise<void>;
  listActivities(from: string, to: string): Promise<ActivityRecord[]>;
  findActivity(id: string): Promise<ActivityRecord | null>;
  insertActivity(activity: ActivityRecord): Promise<void>;
  updateActivity(activity: ActivityRecord): Promise<void>;
  listDestinations(): Promise<DestinationRecord[]>;
  insertDestination(destination: DestinationRecord): Promise<void>;
  updateDestination(destination: DestinationRecord): Promise<void>;
  listHolidays(from: string, to: string): Promise<HolidayRecord[]>;
  findHoliday(id: string): Promise<HolidayRecord | null>;
  insertHoliday(holiday: HolidayRecord): Promise<void>;
  deleteHoliday(id: string): Promise<void>;
  listApprovedCompensatories(from: string, to: string): Promise<ApprovedCompensatory[]>;
}
export interface DailyRosterStore {
  transaction<T>(work: (tx: DailyRosterTransaction) => Promise<T>): Promise<T>;
}

export type RosterView = Omit<RosterRecord, "plannedAt" | "confirmedAt"> & {
  plannedAt: string;
  confirmedAt: string | null;
};
export type RosterDayView = {
  date: string;
  roster: RosterView | null;
  activities: ActivityRecord[];
  approvedCompensatories: ApprovedCompensatory[];
};
export type AgentMonthView = {
  staffId: string;
  /** Only confirmed dates. */
  confirmed: AgentLedger | null;
  /** Confirmed dates plus the loaded plans. */
  projected: AgentLedger;
};
export type RosterMonthView = {
  year: number;
  month: number;
  today: string;
  days: { date: string; status: RosterRecord["status"] }[];
  agents: AgentMonthView[];
  notices: RosterNotice[];
  /** The whole year, to manage the calendar from any month. */
  holidays: HolidayRecord[];
  destinations: DestinationRecord[];
  staff: RosterStaff[];
};

type Operation = { clientOperationId: string };

const DAY = 1440;
const MAX_ENTRIES = 200;

const currentEntries = (roster: RosterRecord) =>
  roster.status === "confirmed" ? roster.worked : roster.planned;

function assertDate(date: string) {
  addOperationalDays(date, 0);
}

function cleanText(value: string | null, limit: number, label: string): string | null {
  const text = value?.trim() ?? "";
  if (text.length > limit) throw new Error(`${label} admite hasta ${limit} caracteres.`);
  return text || null;
}

function requiredReason(value: string | null) {
  const reason = cleanText(value, 500, "El motivo");
  if (!reason) throw new Error("El motivo es obligatorio.");
  return reason;
}

function normalizeEntries(entries: RosterEntry[], staffIds: Set<string>): RosterEntry[] {
  if (!entries.length) throw new Error("Agregá al menos un agente al parte.");
  if (entries.length > MAX_ENTRIES) throw new Error(`El parte admite hasta ${MAX_ENTRIES} filas.`);
  return entries.map((entry) => {
    if (!staffIds.has(entry.staffId)) throw new Error("No se encontró el agente.");
    const note = cleanText(entry.note, 300, "La nota");
    const unit = cleanText(entry.unit, 40, "El móvil");
    if (entry.kind === "leave" || entry.kind === "compensatory")
      return {
        staffId: entry.staffId,
        kind: entry.kind,
        unit,
        startMinute: null,
        endMinute: null,
        note,
      };
    const { startMinute, endMinute } = entry;
    if (!unit) throw new Error("Indicá el móvil de cada guardia.");
    if (
      !Number.isInteger(startMinute) ||
      !Number.isInteger(endMinute) ||
      startMinute! < 0 ||
      endMinute! <= startMinute! ||
      endMinute! > 2 * DAY
    )
      throw new Error("Revisá los horarios: la salida debe ser posterior a la entrada.");
    return { staffId: entry.staffId, kind: entry.kind, unit, startMinute, endMinute, note };
  });
}

function rosterView(roster: RosterRecord): RosterView {
  return {
    ...roster,
    plannedAt: roster.plannedAt.toISOString(),
    confirmedAt: roster.confirmedAt?.toISOString() ?? null,
  };
}

const rosterState = ({ date, status, version, planned, worked }: RosterRecord) => ({
  date,
  status,
  version,
  planned,
  worked,
});

/** True once the last guard of the date has ended, in Argentina time (UTC-3, no DST). */
export function hasRosterEnded(date: string, entries: RosterEntry[], now: Date): boolean {
  const ends = entries.flatMap((entry) => (entry.endMinute === null ? [] : [entry.endMinute]));
  const end = Date.parse(`${date}T00:00:00.000-03:00`) + Math.max(...ends, 0) * 60_000;
  return now.getTime() >= (ends.length ? end : end + DAY * 60_000);
}

export function createDailyRosterService(
  store: DailyRosterStore,
  newId: () => string = () => crypto.randomUUID(),
) {
  async function authorize(tx: DailyRosterTransaction, userId: string) {
    const actor = await tx.findActor(userId);
    if (!actor?.isActive) throw new Error("La cuenta está inactiva o no existe.");
    if (!actor.isAdmin) throw new Error("Se requiere administración.");
  }

  type WriteContext = {
    tx: DailyRosterTransaction;
    audit(record: Omit<RosterAuditRecord, "id" | "actorUserId" | "operationId">): Promise<void>;
  };

  /** Authorizes, makes the write idempotent and returns the id of the written record. */
  async function write(
    userId: string,
    action: string,
    { clientOperationId, ...payload }: Operation,
    work: (context: WriteContext) => Promise<string>,
  ): Promise<{ id: string }> {
    return store.transaction(async (tx) => {
      await authorize(tx, userId);
      await tx.lock(`${userId}:${clientOperationId}`);
      const payloadHash = createHash("sha256")
        .update(JSON.stringify({ action, payload }))
        .digest("hex");
      const prior = await tx.findOperation(userId, clientOperationId);
      if (prior) {
        if (prior.payloadHash !== payloadHash)
          throw new Error("La clave de operación ya fue usada con otros datos.");
        return { id: prior.resultId };
      }
      const id = await work({
        tx,
        audit: (record) =>
          tx.insertAudit({
            ...record,
            id: newId(),
            actorUserId: userId,
            operationId: clientOperationId,
          }),
      });
      await tx.insertOperation(userId, clientOperationId, action, payloadHash, id);
      return { id };
    });
  }

  async function lockedRoster(tx: DailyRosterTransaction, date: string) {
    assertDate(date);
    await tx.lock(`daily-roster:${date}`);
    return (await tx.listRosters(date, date))[0] ?? null;
  }

  async function lockedActivity(tx: DailyRosterTransaction, id: string) {
    await tx.lock(`staff-extra-activity:${id}`);
    const activity = await tx.findActivity(id);
    if (!activity) throw new Error("No se encontró el viaje o evento.");
    if (activity.status === "void") throw new Error("El viaje o evento ya está anulado.");
    return activity;
  }

  function assertVersion(current: { version: number } | null, expected: number | null) {
    if ((current?.version ?? null) !== expected)
      throw new Error("Otra persona cambió estos datos. Actualizá la página y revisá.");
  }

  const staffIds = async (tx: DailyRosterTransaction) =>
    new Set((await tx.listStaff()).map((staff) => staff.id));

  async function normalizeActivity(
    tx: DailyRosterTransaction,
    input: ActivityFields,
  ): Promise<ActivityFields> {
    assertDate(input.date);
    if (!(await staffIds(tx)).has(input.staffId)) throw new Error("No se encontró el agente.");
    const description = cleanText(input.description, 120, "La descripción");
    const { startMinute: start, endMinute: end } = input;
    if (
      (start === null && end !== null) ||
      (start !== null && (!Number.isInteger(start) || start < 0 || start >= 2 * DAY)) ||
      (end !== null && (!Number.isInteger(end) || end <= start! || end > 3 * DAY))
    )
      throw new Error("Revisá los horarios: el regreso debe ser posterior a la salida.");
    if (input.kind === "event") {
      if (!description) throw new Error("Indicá el evento.");
      return { ...input, destinationId: null, description };
    }
    if (input.destinationId) {
      const known = (await tx.listDestinations()).some((item) => item.id === input.destinationId);
      if (!known) throw new Error("No se encontró el destino.");
    } else if (!description) throw new Error("Indicá el destino.");
    return { ...input, description };
  }

  return {
    async getDay(userId: string, { date }: { date: string }): Promise<RosterDayView> {
      assertDate(date);
      return store.transaction(async (tx) => {
        await authorize(tx, userId);
        const [roster] = await tx.listRosters(date, date);
        return {
          date,
          roster: roster ? rosterView(roster) : null,
          activities: await tx.listActivities(date, date),
          approvedCompensatories: await tx.listApprovedCompensatories(date, date),
        };
      });
    },

    async getMonth(
      userId: string,
      { year, month }: { year: number; month: number },
    ): Promise<RosterMonthView> {
      const first = `${year}-${String(month).padStart(2, "0")}-01`;
      const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
      assertDate(first);
      // Guards from the last day before and trips that run into the next month need the margin.
      // The week before also keeps its pending dates in sight when a new month starts.
      const from = addOperationalDays(first, -7);
      const to = addOperationalDays(last, 3);
      return store.transaction(async (tx) => {
        await authorize(tx, userId);
        const now = await tx.databaseNow();
        const rosters = await tx.listRosters(from, to);
        const activities = (await tx.listActivities(first, last)).filter(
          (activity) => activity.status === "active",
        );
        const destinations = await tx.listDestinations();
        const holidays = await tx.listHolidays(`${year}-01-01`, `${year}-12-31`);
        const distances = new Map(destinations.map((item) => [item.id, item.distanceKm]));
        const confirmedDates = new Set(
          rosters.filter((roster) => roster.status === "confirmed").map((roster) => roster.date),
        );
        const entriesWhere = (include: (date: string) => boolean) =>
          rosters
            .filter((roster) => include(roster.date))
            .flatMap((roster) =>
              currentEntries(roster).map((entry): LedgerEntry => ({ ...entry, date: roster.date })),
            );
        const ledger = (dates: Set<string> | null) =>
          computeMonthlyLedger({
            year,
            month,
            entries: entriesWhere((date) => !dates || dates.has(date)),
            uncountedEntries: entriesWhere((date) => !!dates && !dates.has(date)),
            activities: activities
              .filter((activity) => !dates || dates.has(activity.date))
              .map((activity): LedgerActivity => ({
                ...activity,
                distanceKm: activity.destinationId
                  ? (distances.get(activity.destinationId) ?? null)
                  : null,
              })),
            holidays: holidays.map((holiday) => holiday.date),
          });
        const confirmed = new Map(ledger(confirmedDates).map((item) => [item.staffId, item]));
        const agents = ledger(null).map((projected): AgentMonthView => ({
          staffId: projected.staffId,
          confirmed: confirmed.get(projected.staffId) ?? null,
          projected,
        }));
        const today = getOperationalDate(now);
        return {
          year,
          month,
          today,
          days: rosters
            .filter((roster) => roster.date >= first && roster.date <= last)
            .map(({ date, status }) => ({ date, status })),
          agents,
          notices: buildRosterNotices({
            from,
            inUseSince: await tx.firstRosterDate(),
            first,
            last,
            today,
            rosters: rosters.map((roster) => ({
              date: roster.date,
              status: roster.status,
              ended: hasRosterEnded(roster.date, currentEntries(roster), now),
              entries: currentEntries(roster),
            })),
            agents,
            activities,
            approvedCompensatories: await tx.listApprovedCompensatories(first, last),
          }),
          holidays,
          destinations,
          staff: await tx.listStaff(),
        };
      });
    },

    async savePlan(
      userId: string,
      input: Operation & { date: string; expectedVersion: number | null; entries: RosterEntry[] },
    ) {
      return write(userId, "roster_plan", input, async ({ tx, audit }) => {
        const before = await lockedRoster(tx, input.date);
        assertVersion(before, input.expectedVersion);
        if (before?.status === "confirmed")
          throw new Error("El parte ya está confirmado: corregí lo trabajado.");
        const planned = normalizeEntries(input.entries, await staffIds(tx));
        const after: RosterRecord = {
          id: before?.id ?? newId(),
          date: input.date,
          status: "planned",
          version: (before?.version ?? 0) + 1,
          plannedByUserId: userId,
          plannedAt: await tx.databaseNow(),
          confirmedByUserId: null,
          confirmedAt: null,
          planned,
          worked: [],
        };
        await (before ? tx.updateRoster(after) : tx.insertRoster(after));
        await audit({
          entity: "roster",
          entityId: after.id,
          action: "planned",
          reason: null,
          beforeState: before && rosterState(before),
          afterState: rosterState(after),
        });
        return after.id;
      });
    },

    /** Confirms what was worked. On a confirmed date it is a correction and needs a reason. */
    async confirmDay(
      userId: string,
      input: Operation & {
        date: string;
        expectedVersion: number;
        entries: RosterEntry[];
        reason: string | null;
      },
    ) {
      return write(userId, "roster_confirm", input, async ({ tx, audit }) => {
        const before = await lockedRoster(tx, input.date);
        assertVersion(before, input.expectedVersion);
        if (!before) throw new Error("Cargá primero la planificación de esa fecha.");
        const correction = before.status === "confirmed";
        const reason = correction ? requiredReason(input.reason) : null;
        const worked = normalizeEntries(input.entries, await staffIds(tx));
        const now = await tx.databaseNow();
        // The plan counts too: shortening a row must not close a day that is still running.
        if (!hasRosterEnded(input.date, [...before.planned, ...worked], now))
          throw new Error("Todavía hay guardias en curso: confirmá el parte cuando terminen.");
        const after: RosterRecord = {
          ...before,
          status: "confirmed",
          version: before.version + 1,
          confirmedByUserId: userId,
          confirmedAt: now,
          worked,
        };
        await tx.updateRoster(after);
        await audit({
          entity: "roster",
          entityId: after.id,
          action: correction ? "corrected" : "confirmed",
          reason,
          beforeState: rosterState(before),
          afterState: rosterState(after),
        });
        return after.id;
      });
    },

    async saveActivity(
      userId: string,
      input: Operation & ActivityFields & { id: string | null; expectedVersion: number | null },
    ) {
      return write(userId, "roster_activity", input, async ({ tx, audit }) => {
        const before = input.id ? await lockedActivity(tx, input.id) : null;
        assertVersion(before, input.expectedVersion);
        const { staffId, date, kind, destinationId, description, startMinute, endMinute } = input;
        const fields = await normalizeActivity(tx, {
          staffId,
          date,
          kind,
          destinationId,
          description,
          startMinute,
          endMinute,
        });
        const after: ActivityRecord = {
          ...fields,
          id: before?.id ?? newId(),
          status: "active",
          version: (before?.version ?? 0) + 1,
          createdByUserId: before?.createdByUserId ?? userId,
        };
        await (before ? tx.updateActivity(after) : tx.insertActivity(after));
        await audit({
          entity: "activity",
          entityId: after.id,
          action: before ? "updated" : "created",
          reason: null,
          beforeState: before,
          afterState: after,
        });
        return after.id;
      });
    },

    async voidActivity(
      userId: string,
      input: Operation & { id: string; expectedVersion: number; reason: string },
    ) {
      return write(userId, "roster_activity_void", input, async ({ tx, audit }) => {
        const before = await lockedActivity(tx, input.id);
        assertVersion(before, input.expectedVersion);
        const reason = requiredReason(input.reason);
        const after: ActivityRecord = { ...before, status: "void", version: before.version + 1 };
        await tx.updateActivity(after);
        await audit({
          entity: "activity",
          entityId: after.id,
          action: "voided",
          reason,
          beforeState: before,
          afterState: after,
        });
        return after.id;
      });
    },

    async saveDestination(
      userId: string,
      input: Operation & {
        id: string | null;
        expectedVersion: number | null;
        name: string;
        distanceKm: number;
      },
    ) {
      return write(userId, "roster_destination", input, async ({ tx, audit }) => {
        await tx.lock("trip-destinations");
        const destinations = await tx.listDestinations();
        const before = input.id
          ? (destinations.find((item) => item.id === input.id) ?? null)
          : null;
        if (input.id && !before) throw new Error("No se encontró el destino.");
        assertVersion(before, input.expectedVersion);
        const name = cleanText(input.name, 80, "El destino");
        if (!name) throw new Error("Indicá el destino.");
        if (!Number.isInteger(input.distanceKm) || input.distanceKm < 1 || input.distanceKm > 5000)
          throw new Error("La distancia debe ser un número entero entre 1 y 5000 km.");
        const normalizedName = normalizeName(name);
        if (
          destinations.some(
            (item) => item.normalizedName === normalizedName && item.id !== before?.id,
          )
        )
          throw new Error("Ese destino ya está en la lista.");
        const after: DestinationRecord = {
          id: before?.id ?? newId(),
          name,
          normalizedName,
          distanceKm: input.distanceKm,
          version: (before?.version ?? 0) + 1,
        };
        await (before ? tx.updateDestination(after) : tx.insertDestination(after));
        await audit({
          entity: "destination",
          entityId: after.id,
          action: before ? "updated" : "created",
          reason: null,
          beforeState: before,
          afterState: after,
        });
        return after.id;
      });
    },

    async addHoliday(
      userId: string,
      input: Operation & { date: string; name: string; kind: HolidayRecord["kind"] },
    ) {
      return write(userId, "roster_holiday", input, async ({ tx, audit }) => {
        assertDate(input.date);
        await tx.lock(`calendar-holiday:${input.date}`);
        if ((await tx.listHolidays(input.date, input.date)).length)
          throw new Error("Esa fecha ya está cargada como feriado o no laborable.");
        const name = cleanText(input.name, 120, "El nombre");
        if (!name) throw new Error("Indicá el nombre del feriado.");
        const holiday: HolidayRecord = { id: newId(), date: input.date, name, kind: input.kind };
        await tx.insertHoliday(holiday);
        await audit({
          entity: "holiday",
          entityId: holiday.id,
          action: "created",
          reason: null,
          beforeState: null,
          afterState: holiday,
        });
        return holiday.id;
      });
    },

    async removeHoliday(userId: string, input: Operation & { id: string }) {
      return write(userId, "roster_holiday_remove", input, async ({ tx, audit }) => {
        const holiday = await tx.findHoliday(input.id);
        if (!holiday) throw new Error("No se encontró el feriado.");
        await tx.deleteHoliday(holiday.id);
        await audit({
          entity: "holiday",
          entityId: holiday.id,
          action: "removed",
          reason: null,
          beforeState: holiday,
          afterState: null,
        });
        return holiday.id;
      });
    },
  };
}

function normalizeName(name: string) {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es-AR")
    .replace(/\s+/g, " ")
    .trim();
}
