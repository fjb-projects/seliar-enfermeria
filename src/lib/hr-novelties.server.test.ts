import { beforeEach, describe, expect, it } from "vitest";
import type { HrMotive } from "./hr-novelty-catalog";
import type { HrReportEvent } from "./hr-novelties";
import {
  createHrNoveltiesService,
  type HrNoveltiesTransaction,
  type SaveNoveltyInput,
  type StoredNovelty,
  type StoredReport,
} from "./hr-novelties.server";

type Row = StoredNovelty & { clientOperationId: string; reason?: string };
let rows: Row[];
let reports: (StoredReport & { events: HrReportEvent[] })[];
let motives: (HrMotive & { matchKey: string })[];
let audits: string[];
let today: string;
let sequence: number;
const nextId = (prefix: string) => `${prefix}${++sequence}`;

const dateOf = (reportId: string | null) => reports.find(({ id }) => id === reportId)?.date ?? null;
const full = (row: Row) => ({ ...row, staffName: `Agente ${row.staffId}`, dni: "11111111" });
const tx: HrNoveltiesTransaction = {
  findAdministrator: async (id) => (id === "admin" ? { name: "Coordinación" } : null),
  staffExists: async (id) => id.startsWith("s"),
  listMotives: async () => motives,
  insertMotive: async (motive) => {
    const same = motives.find(({ matchKey }) => matchKey === motive.matchKey);
    if (same) return same;
    motives.push({ ...motive, key: nextId("custom:") });
    return motives.at(-1)!;
  },
  listUsedMotives: async () => [],
  listOpenNovelties: async () => rows.filter((row) => !row.reportId && !row.voided).map(full),
  listStaffNovelties: async () => [],
  listNoveltyDays: async () =>
    rows.map(({ startDate, reportId, inReport }) => ({
      startDate,
      reportDate: dateOf(reportId),
      inReport,
    })),
  findNovelty: async (id) => rows.find((row) => row.id === id) ?? null,
  findNoveltyOperation: async (id) => rows.find((row) => row.clientOperationId === id) ?? null,
  hasSameAbsence: async (values, exceptId) =>
    rows.some(
      (row) =>
        !row.voided &&
        row.id !== exceptId &&
        row.staffId === values.staffId &&
        row.motiveKey === values.motiveKey &&
        row.startDate === values.startDate,
    ),
  insertNovelty: async (clientOperationId, values) => {
    rows.push({
      ...values,
      clientOperationId,
      id: nextId("n"),
      version: 1,
      reportId: null,
      voided: false,
    });
    return rows.at(-1)!.id;
  },
  updateNovelty: async (id, version, values) => {
    rows = rows.map((row) => (row.id === id ? { ...row, ...values, version } : row));
  },
  voidNovelty: async (id, version) => {
    rows = rows.map((row) => (row.id === id ? { ...row, version, voided: true } : row));
  },
  audit: async ({ action }) => void audits.push(action),
  listReports: async (limit) =>
    [...reports].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit),
  findReport: async (date) => reports.find((report) => report.date === date) ?? null,
  latestSentDate: async () =>
    reports
      .filter(({ status }) => status === "sent")
      .map(({ date }) => date)
      .sort()
      .at(-1) ?? null,
  saveSnapshot: async (snapshot) => {
    const report = reports.find(({ date }) => date === snapshot.date);
    if (report) report.snapshot = snapshot;
    else
      reports.push({
        id: nextId("r"),
        date: snapshot.date,
        status: "pending",
        snapshot,
        events: [],
      });
    return (report ?? reports.at(-1)!).id;
  },
  setReportStatus: async (id, status) => {
    reports.find((report) => report.id === id)!.status = status;
  },
  addReportEvent: async (id, action, actor) => {
    const { events } = reports.find((report) => report.id === id)!;
    events.push({ id: nextId("e"), action, actorName: actor.name, occurredAt: new Date(0) });
  },
  assignNovelties: async (ids, reportId) => {
    rows = rows.map((row) => (ids.includes(row.id) ? { ...row, reportId } : row));
  },
  releaseNovelties: async (reportId) => {
    rows = rows.map((row) => (row.reportId === reportId ? { ...row, reportId: null } : row));
  },
};
const service = createHrNoveltiesService({ transaction: (work) => work(tx) }, () => today);

const input = (extra: Partial<SaveNoveltyInput> = {}): SaveNoveltyInput => ({
  clientOperationId: nextId("op"),
  edit: null,
  staffId: "s1",
  motiveKey: "63j",
  startDate: "2026-12-28",
  endDate: null,
  note: null,
  presentFrom: null,
  inReport: true,
  ...extra,
});
const load = (extra?: Partial<SaveNoveltyInput>) => service.save("admin", input(extra));
const workspace = () => service.workspace("admin", { reportLimit: 30 });
const download = (date = "2026-12-28") => service.download("admin", { date, responsible: "Resp." });
const lastDownload = (date: string) =>
  reports
    .find((report) => report.date === date)!
    .events.filter(({ action }) => action === "downloaded")
    .at(-1)!.id;
const send = (date = "2026-12-28") =>
  service.send("admin", { date, downloadId: lastDownload(date) });

beforeEach(() => {
  rows = [];
  reports = [];
  motives = [];
  audits = [];
  today = "2026-12-29";
  sequence = 0;
});

describe("loading HR novelties", () => {
  it("requires an active administrator in every action", async () => {
    const calls = [
      service.workspace("efa", { reportLimit: 30 }),
      service.staff("efa", { staffId: "s1" }),
      service.addMotive("efa", { name: "x", article: null, clause: null }),
      service.save("efa", input()),
      service.void("efa", { id: "n1", version: 1, reason: "x" }),
      service.download("efa", { date: "2026-12-28", responsible: "x" }),
      service.send("efa", { date: "2026-12-28", downloadId: "e1" }),
      service.reopen("efa", { date: "2026-12-28" }),
    ];
    for (const call of calls) await expect(call).rejects.toThrow("administración vigente");
    expect(rows).toEqual([]);
  });
  it("copies the article of the motive", async () => {
    await load();
    expect(rows[0]).toMatchObject({
      article: "63",
      clause: "j",
      motiveName: "Fallecimiento de familiar",
    });
    expect(audits).toEqual(["created"]);
  });
  it("saves a retried load once and refuses the key with other data", async () => {
    const data = input();
    await service.save("admin", data);
    await service.save("admin", data);
    expect(rows).toHaveLength(1);
    await expect(service.save("admin", { ...data, note: "otra" })).rejects.toThrow(
      "clave de operación",
    );
  });
  it("refuses repeated absences, bad ranges and unknown data", async () => {
    await load();
    await expect(load()).rejects.toThrow("ya tiene cargada");
    await expect(load({ endDate: "2026-12-28", motiveKey: "14" })).rejects.toThrow("posterior");
    await expect(load({ staffId: "x" })).rejects.toThrow("agente");
    await expect(load({ motiveKey: "53a" })).rejects.toThrow("motivo");
  });
  it("adds a motive once and lets it be used", async () => {
    const first = await service.addMotive("admin", {
      name: "Comisión",
      article: null,
      clause: null,
    });
    const again = await service.addMotive("admin", {
      name: " comision ",
      article: null,
      clause: null,
    });
    expect(again.key).toBe(first.key);
    await load({ motiveKey: first.key });
    expect(rows[0]!.motiveName).toBe("Comisión");
    await expect(
      service.addMotive("admin", { name: "x", article: null, clause: "a" }),
    ).rejects.toThrow("necesita un artículo");
  });
  it("edits an open novelty with its current version only", async () => {
    await load();
    const edit = { id: rows[0]!.id, version: 1 };
    await load({ edit, note: "corregida" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ note: "corregida", version: 2 });
    await expect(load({ edit })).rejects.toThrow("Otra persona");
  });
  it("voids a novelty and frees the date", async () => {
    await load();
    await service.void("admin", { id: rows[0]!.id, version: 1, reason: "Error" });
    expect((await workspace()).open).toEqual([]);
    await load();
    expect(audits).toEqual(["created", "voided", "created"]);
  });
});

describe("HR reports", () => {
  it("collects what was not informed up to yesterday and leaves today for the next one", async () => {
    await load({ startDate: "2026-12-24" });
    await load();
    await load({ startDate: "2026-12-29" });
    const data = await workspace();
    expect(data.reportDate).toBe("2026-12-28");
    expect(data.open.map(({ startDate }) => startDate)).toEqual(["2026-12-24", "2026-12-28"]);
    expect(data.upcoming.map(({ startDate }) => startDate)).toEqual(["2026-12-29"]);
    expect(data.report).toBeNull();
    expect(data.responsible).toBe("Coordinación");
  });
  it("counts downloads and warns when something changes afterwards", async () => {
    await load();
    await download();
    await download();
    let data = await workspace();
    expect(data.report!.events.map(({ action }) => action)).toEqual(["downloaded", "downloaded"]);
    expect(data).toMatchObject({ changed: false, responsible: "Resp." });
    await load({ staffId: "s2" });
    data = await workspace();
    expect(data.changed).toBe(true);
  });
  it("does not prepare an empty report or another day", async () => {
    await expect(download()).rejects.toThrow("No hay novedades");
    await expect(download("2026-12-29")).rejects.toThrow("cambió el día");
  });
  it("informs each novelty once and keeps the stored copy", async () => {
    await load();
    await expect(service.send("admin", { date: "2026-12-28", downloadId: "e1" })).rejects.toThrow(
      "Descarga el Excel",
    );
    const snapshot = await download();
    await send();
    const data = await workspace();
    expect(data).toMatchObject({ open: [], changed: false, reopenable: "2026-12-28" });
    expect(data.report).toMatchObject({ status: "sent", snapshot });
    await expect(load({ edit: { id: rows[0]!.id, version: 1 } })).rejects.toThrow("ya se informó");
    today = "2026-12-30";
    expect((await workspace()).open).toEqual([]);
    expect(await download()).toEqual(snapshot);
  });
  it("leaves what changed after the download for the next report", async () => {
    await load();
    await load({ staffId: "s2" });
    await download();
    await load({ edit: { id: rows[1]!.id, version: 1 }, staffId: "s2", note: "corregida" });
    await load({ staffId: "s3" });
    await send();
    expect(rows.map(({ staffId, reportId }) => [staffId, !!reportId])).toEqual([
      ["s1", true],
      ["s2", false],
      ["s3", false],
    ]);
    expect((await workspace()).upcoming).toHaveLength(2);
  });
  it("marks a forgotten report days later without informing twice", async () => {
    await load();
    await download();
    today = "2026-12-30";
    await load({ staffId: "s2", startDate: "2026-12-29" });
    let data = await workspace();
    expect(data).toMatchObject({ unconfirmed: "2026-12-28" });
    expect(data.open).toHaveLength(2);
    await send();
    data = await workspace();
    expect(data.unconfirmed).toBeNull();
    expect(data.open.map(({ staffId }) => staffId)).toEqual(["s2"]);
  });
  it("refuses to send when there is a newer download", async () => {
    await load();
    await download();
    const old = lastDownload("2026-12-28");
    await download();
    await expect(service.send("admin", { date: "2026-12-28", downloadId: old })).rejects.toThrow(
      "más reciente",
    );
  });
  it("reopens only the latest sent report", async () => {
    await load();
    await download();
    await send();
    await service.reopen("admin", { date: "2026-12-28" });
    const data = await workspace();
    expect(data.report!.status).toBe("pending");
    expect(data.open).toHaveLength(1);
    await send();
    today = "2026-12-30";
    await expect(service.reopen("admin", { date: "2026-12-28" })).rejects.toThrow("ya no se puede");
  });
  it("pages the reports", async () => {
    await load();
    await download();
    await send();
    today = "2026-12-30";
    await load({ startDate: "2026-12-29" });
    await download("2026-12-29");
    const data = await service.workspace("admin", { reportLimit: 1 });
    expect(data.reports.map(({ date }) => date)).toEqual(["2026-12-29"]);
    expect(data.hasMoreReports).toBe(true);
  });
});

describe("choosing when and whether HR is told", () => {
  it("keeps a held novelty out of earlier reports, even after others are sent", async () => {
    await load({ startDate: "2026-12-28", presentFrom: "2027-01-04" });
    await load({ staffId: "s2" });
    let data = await workspace();
    expect(data.open.map(({ staffId }) => staffId)).toEqual(["s2"]);
    expect(data.upcoming.map(({ staffId }) => staffId)).toEqual(["s1"]);
    await download();
    await send();
    today = "2027-01-03";
    await expect(download("2027-01-02")).rejects.toThrow("No hay novedades");
    today = "2027-01-04";
    data = await workspace();
    expect(data.open.map(({ staffId }) => staffId)).toEqual(["s1"]);
    expect((await download("2027-01-03")).rows).toHaveLength(1);
  });
  it("records one for the agent only, without a presentation date", async () => {
    await load({ inReport: false, presentFrom: "2027-01-04" });
    expect(rows[0]).toMatchObject({ inReport: false, presentFrom: null });
    const data = await workspace();
    expect([data.open, data.upcoming]).toEqual([[], []]);
    await expect(download()).rejects.toThrow("No hay novedades");
    await expect(load()).rejects.toThrow("ya tiene cargada");
    await load({ edit: { id: rows[0]!.id, version: 1 } });
    expect((await workspace()).open).toHaveLength(1);
  });
  it("informs what was in the file even if it is unchecked afterwards", async () => {
    await load();
    await download();
    await load({ edit: { id: rows[0]!.id, version: 1 }, inReport: false });
    expect((await workspace()).changed).toBe(true);
    await send();
    expect(rows[0]!.reportId).not.toBeNull();
  });
  it("refuses a retried load with another presentation date", async () => {
    const data = input();
    await service.save("admin", data);
    await expect(service.save("admin", { ...data, presentFrom: "2027-01-04" })).rejects.toThrow(
      "clave de operación",
    );
  });
});

describe("presentation date across the year", () => {
  it("waits for its day while other reports are sent", async () => {
    today = "2027-01-01";
    await load({ startDate: "2026-12-31", presentFrom: "2027-01-04", motiveKey: "pedido-medico" });
    await load({ startDate: "2026-12-31", staffId: "s2" });
    expect((await download("2026-12-31")).rows).toHaveLength(1);
    await send("2026-12-31");
    today = "2027-01-03";
    expect(await workspace()).toMatchObject({ open: [], upcoming: [{ startDate: "2026-12-31" }] });
    today = "2027-01-04";
    expect(await workspace()).toMatchObject({ open: [{ startDate: "2026-12-31" }], upcoming: [] });
  });
});
