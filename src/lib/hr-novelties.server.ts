import { findCatalogMotive, normalizeText, type HrMotive } from "./hr-novelty-catalog";
import {
  buildSnapshot,
  dayAndMonth,
  frequentMotives,
  goesInReport,
  isValidRange,
  reportDateFor,
  sameRow,
  skippedDays,
  snapshotChanged,
  toReportRow,
  type HrNovelty,
  type HrReportEvent,
  type HrReportSnapshot,
  type HrReportStatus,
  type HrReportView,
  type SkippedHrDay,
  type StaffHrNovelty,
} from "./hr-novelties";

export type SaveNoveltyInput = {
  clientOperationId: string;
  /** Set to correct an open novelty. */
  edit: { id: string; version: number } | null;
  staffId: string;
  motiveKey: string;
  startDate: string;
  endDate: string | null;
  note: string | null;
  presentFrom: string | null;
  inReport: boolean;
};
export type NoveltyValues = Pick<
  StaffHrNovelty,
  | "staffId"
  | "motiveKey"
  | "motiveName"
  | "article"
  | "clause"
  | "startDate"
  | "endDate"
  | "note"
  | "presentFrom"
  | "inReport"
>;
export type StoredNovelty = NoveltyValues & {
  id: string;
  version: number;
  reportId: string | null;
  voided: boolean;
};
export type StoredReport = {
  id: string;
  date: string;
  status: HrReportStatus;
  snapshot: HrReportSnapshot;
};
export type NewMotive = { name: string; article: string | null; clause: string | null };
type Actor = { userId: string; name: string };

export type HrNoveltiesTransaction = {
  /** Name of an active administrator, or null for anyone else. */
  findAdministrator(userId: string): Promise<{ name: string } | null>;
  staffExists(staffId: string): Promise<boolean>;
  listMotives(): Promise<HrMotive[]>;
  /** The motive with the same key when it was already there. */
  insertMotive(motive: NewMotive & { matchKey: string }, actor: Actor): Promise<HrMotive>;
  /** Motive keys by use since a date, most used first. */
  listUsedMotives(since: string): Promise<string[]>;
  /** Neither informed nor voided. `lock` keeps them unchanged until the transaction ends. */
  listOpenNovelties(lock?: boolean): Promise<HrNovelty[]>;
  listStaffNovelties(staffId: string): Promise<StaffHrNovelty[]>;
  /** Start day and informing report of what was not voided, since a date. */
  listNoveltyDays(
    since: string,
  ): Promise<{ startDate: string; reportDate: string | null; inReport: boolean }[]>;
  /** Locks the row. */
  findNovelty(id: string): Promise<StoredNovelty | null>;
  findNoveltyOperation(clientOperationId: string): Promise<StoredNovelty | null>;
  hasSameAbsence(values: NoveltyValues, exceptId: string | null): Promise<boolean>;
  insertNovelty(clientOperationId: string, values: NoveltyValues, actor: Actor): Promise<string>;
  updateNovelty(id: string, version: number, values: NoveltyValues): Promise<void>;
  voidNovelty(id: string, version: number, reason: string, actor: Actor): Promise<void>;
  audit(entry: {
    noveltyId: string;
    action: "created" | "updated" | "voided";
    actorUserId: string;
    beforeState: Record<string, unknown> | null;
    afterState: Record<string, unknown> | null;
  }): Promise<void>;
  /** Newest first. */
  listReports(limit: number): Promise<(StoredReport & { events: HrReportEvent[] })[]>;
  /** Locks the row. */
  findReport(date: string): Promise<(StoredReport & { events: HrReportEvent[] }) | null>;
  latestSentDate(): Promise<string | null>;
  /** Creates the report of a day or replaces its content, and returns its id. */
  saveSnapshot(snapshot: HrReportSnapshot): Promise<string>;
  setReportStatus(id: string, status: HrReportStatus): Promise<void>;
  addReportEvent(id: string, action: HrReportEvent["action"], actor: Actor): Promise<void>;
  assignNovelties(ids: string[], reportId: string): Promise<void>;
  releaseNovelties(reportId: string): Promise<void>;
};
export type HrNoveltiesStore = {
  transaction<T>(work: (tx: HrNoveltiesTransaction) => Promise<T>): Promise<T>;
};

export type HrWorkspace = {
  /** The day this report closes: yesterday. */
  reportDate: string;
  /** The report of that day once it was downloaded, or null. */
  report: HrReportView | null;
  /** Whether something changed since the last download. Always false once sent. */
  changed: boolean;
  responsible: string;
  /** Goes in the report of `reportDate`. Empty once it was sent. */
  open: HrNovelty[];
  /** Waits for the next report. */
  upcoming: HrNovelty[];
  /** An earlier report that was downloaded and never marked, while its novelties are still open. */
  unconfirmed: string | null;
  motives: HrMotive[];
  frequent: string[];
  reports: HrReportView[];
  hasMoreReports: boolean;
  skipped: SkippedHrDay[];
  /** The only sent report that can still be reopened. */
  reopenable: string | null;
};

export type StaffHrRecord = {
  novelties: StaffHrNovelty[];
  motives: HrMotive[];
  frequent: string[];
  reportDate: string;
};

const matchKey = ({ name, article, clause }: NewMotive) =>
  [name, article ?? "", clause ?? ""].map(normalizeText).join("|");
const downloadsOf = (events: readonly HrReportEvent[]) =>
  events.filter(({ action }) => action === "downloaded");
const view = ({ date, status, snapshot, events }: HrReportView): HrReportView => ({
  date,
  status,
  snapshot,
  events,
});

export function createHrNoveltiesService(store: HrNoveltiesStore, today: () => string) {
  function run<T>(
    userId: string,
    work: (tx: HrNoveltiesTransaction, actor: Actor) => Promise<T>,
  ): Promise<T> {
    return store.transaction(async (tx) => {
      const admin = await tx.findAdministrator(userId);
      if (!admin) throw new Error("Se requiere administración vigente.");
      return work(tx, { userId, name: admin.name });
    });
  }

  async function resolveMotive(tx: HrNoveltiesTransaction, key: string): Promise<HrMotive> {
    const motive =
      findCatalogMotive(key) ?? (await tx.listMotives()).find((item) => item.key === key);
    if (!motive) throw new Error("El motivo elegido ya no existe. Elige otro.");
    return motive;
  }

  /** By use since the middle of last year. */
  async function frequent(tx: HrNoveltiesTransaction, motives: readonly HrMotive[]) {
    const since = `${Number(today().slice(0, 4)) - 1}-07-01`;
    return frequentMotives(await tx.listUsedMotives(since), motives);
  }

  return {
    workspace(userId: string, { reportLimit }: { reportLimit: number }): Promise<HrWorkspace> {
      return run(userId, async (tx, actor) => {
        const reportDate = reportDateFor(today());
        const open = await tx.listOpenNovelties();
        const listed = await tx.listReports(reportLimit + 1);
        const reports = listed.slice(0, reportLimit);
        const motives = await tx.listMotives();
        const report = reports.find(({ date }) => date === reportDate) ?? null;
        const responsible = (report ?? reports[0])?.snapshot.responsible ?? actor.name;
        const sent = report?.status === "sent";
        const oldest = reports.at(-1)?.date ?? reportDate;
        // What is only for the agent history is never waiting for HR.
        const waiting = open.filter(({ inReport }) => inReport);
        const openIds = new Set(waiting.map(({ id }) => id));
        const unconfirmed = reports.find(
          ({ date, status, snapshot }) =>
            date < reportDate &&
            status === "pending" &&
            snapshot.rows.some(({ noveltyId }) => openIds.has(noveltyId)),
        );
        const latestSent = await tx.latestSentDate();
        return {
          reportDate,
          report: report && view(report),
          changed:
            !!report &&
            !sent &&
            snapshotChanged(report.snapshot, buildSnapshot(reportDate, responsible, open)),
          responsible,
          open: sent ? [] : waiting.filter((novelty) => goesInReport(novelty, reportDate)),
          upcoming: sent
            ? waiting
            : waiting.filter((novelty) => !goesInReport(novelty, reportDate)),
          unconfirmed: unconfirmed?.date ?? null,
          motives,
          frequent: await frequent(tx, motives),
          reports: reports.map(view),
          hasMoreReports: listed.length > reportLimit,
          skipped: skippedDays(
            await tx.listNoveltyDays(oldest),
            reports.map(({ date }) => date),
            reportDate,
          ),
          reopenable: latestSent && latestSent >= reportDate ? latestSent : null,
        };
      });
    },

    /** An agent's record and what is needed to load another novelty there. */
    staff(userId: string, { staffId }: { staffId: string }): Promise<StaffHrRecord> {
      return run(userId, async (tx) => {
        const motives = await tx.listMotives();
        return {
          novelties: await tx.listStaffNovelties(staffId),
          motives,
          frequent: await frequent(tx, motives),
          reportDate: reportDateFor(today()),
        };
      });
    },

    addMotive(userId: string, input: NewMotive): Promise<HrMotive> {
      return run(userId, async (tx, actor) => {
        if (input.clause && !input.article) throw new Error("El inciso necesita un artículo.");
        return tx.insertMotive({ ...input, matchKey: matchKey(input) }, actor);
      });
    },

    save(userId: string, input: SaveNoveltyInput): Promise<void> {
      return run(userId, async (tx, actor) => {
        if (!isValidRange(input.startDate, input.endDate))
          throw new Error("La fecha final tiene que ser posterior a la inicial.");
        const presentFrom = input.inReport ? input.presentFrom : null;
        const before = input.edit ? await tx.findNovelty(input.edit.id) : null;
        if (input.edit) {
          if (!before || before.voided) throw new Error("La novedad ya no existe.");
          if (before.reportId)
            throw new Error("Esta novedad ya se informó a RRHH y no se puede modificar.");
          if (before.version !== input.edit.version)
            throw new Error("Otra persona modificó esta novedad. Actualiza la página.");
        } else {
          const prior = await tx.findNoveltyOperation(input.clientOperationId);
          // A retry of the same load is fine; the same key with other data is not.
          const keys = [
            "staffId",
            "motiveKey",
            "startDate",
            "endDate",
            "note",
            "inReport",
          ] as const;
          if (prior) {
            if (keys.some((key) => prior[key] !== input[key]) || prior.presentFrom !== presentFrom)
              throw new Error("La clave de operación ya fue usada con otros datos.");
            return;
          }
        }
        if (!(await tx.staffExists(input.staffId))) throw new Error("No se encontró el agente.");
        const motive = await resolveMotive(tx, input.motiveKey);
        const values: NoveltyValues = {
          staffId: input.staffId,
          motiveKey: motive.key,
          motiveName: motive.name,
          article: motive.article,
          clause: motive.clause,
          startDate: input.startDate,
          endDate: input.endDate,
          note: input.note,
          presentFrom,
          inReport: input.inReport,
        };
        if (await tx.hasSameAbsence(values, before?.id ?? null))
          throw new Error("Este agente ya tiene cargada esa novedad para la misma fecha.");
        const noveltyId =
          before?.id ?? (await tx.insertNovelty(input.clientOperationId, values, actor));
        if (before) await tx.updateNovelty(before.id, before.version + 1, values);
        await tx.audit({
          noveltyId,
          action: before ? "updated" : "created",
          actorUserId: actor.userId,
          beforeState: before && { ...before },
          afterState: values,
        });
      });
    },

    /** An informed novelty can be voided too: the sent report keeps its copy. */
    void(
      userId: string,
      { id, version, reason }: { id: string; version: number; reason: string },
    ): Promise<void> {
      return run(userId, async (tx, actor) => {
        const before = await tx.findNovelty(id);
        if (!before || before.voided) throw new Error("La novedad ya no existe.");
        if (before.version !== version)
          throw new Error("Otra persona modificó esta novedad. Actualiza la página.");
        await tx.voidNovelty(id, version + 1, reason, actor);
        await tx.audit({
          noveltyId: id,
          action: "voided",
          actorUserId: actor.userId,
          beforeState: { ...before },
          afterState: { voidReason: reason },
        });
      });
    },

    /** Records a download and returns the content of the file. */
    download(
      userId: string,
      { date, responsible }: { date: string; responsible: string },
    ): Promise<HrReportSnapshot> {
      return run(userId, async (tx, actor) => {
        const report = await tx.findReport(date);
        // Any report but the current one is downloaded again exactly as it was.
        if (report && (report.status === "sent" || date !== reportDateFor(today()))) {
          await tx.addReportEvent(report.id, "downloaded", actor);
          return report.snapshot;
        }
        if (date !== reportDateFor(today()))
          throw new Error("Ya cambió el día. Actualiza la página para preparar el parte nuevo.");
        const snapshot = buildSnapshot(date, responsible, await tx.listOpenNovelties(true));
        if (!snapshot.rows.length) throw new Error("No hay novedades para informar en este parte.");
        await tx.addReportEvent(await tx.saveSnapshot(snapshot), "downloaded", actor);
        return snapshot;
      });
    },

    /**
     * Marks the last downloaded file as sent, today or days later. What was edited or added after
     * that download was not in the file, so it stays open for the next report.
     */
    send(
      userId: string,
      { date, downloadId }: { date: string; downloadId: string },
    ): Promise<void> {
      return run(userId, async (tx, actor) => {
        const report = await tx.findReport(date);
        const last = report && downloadsOf(report.events).at(-1);
        if (!report || !last)
          throw new Error("Descarga el Excel antes de marcar el parte como enviado.");
        if (report.status === "sent") return;
        if (last.id !== downloadId)
          throw new Error("Hay una descarga más reciente de este parte. Actualiza la página.");
        const current = new Map(
          (await tx.listOpenNovelties(true)).map((novelty) => [novelty.id, toReportRow(novelty)]),
        );
        const informed = report.snapshot.rows
          .filter((row) => {
            const now = current.get(row.noveltyId);
            return now && sameRow(row, now);
          })
          .map(({ noveltyId }) => noveltyId);
        if (informed.length) await tx.assignNovelties(informed, report.id);
        await tx.setReportStatus(report.id, "sent");
        await tx.addReportEvent(report.id, "sent", actor);
      });
    },

    /** Undoes an accidental "sent" on the latest report. */
    reopen(userId: string, { date }: { date: string }): Promise<void> {
      return run(userId, async (tx, actor) => {
        const report = await tx.findReport(date);
        if (!report || report.status !== "sent") throw new Error("Este parte no está enviado.");
        if (date < reportDateFor(today()) || (await tx.latestSentDate()) !== date)
          throw new Error(
            `El parte del ${dayAndMonth(date)} ya no se puede reabrir. Solo se reabre el último.`,
          );
        await tx.releaseNovelties(report.id);
        await tx.setReportStatus(report.id, "pending");
        await tx.addReportEvent(report.id, "reopened", actor);
      });
    },
  };
}
