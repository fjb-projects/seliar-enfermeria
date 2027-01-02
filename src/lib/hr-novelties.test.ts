import { describe, expect, it } from "vitest";
import {
  buildSnapshot,
  countDownloads,
  daysInYear,
  frequentMotives,
  longHrDate,
  nearbyNovelties,
  noveltyLabel,
  noveltyPeriod,
  displayEventTime,
  reportList,
  reportEmail,
  skippedDays,
  snapshotChanged,
  yearTotals,
  type HrNovelty,
  type StaffHrNovelty,
} from "./hr-novelties";

const novelty = (extra: Partial<HrNovelty> = {}): HrNovelty => ({
  id: "n1",
  version: 1,
  staffId: "s1",
  staffName: "Prueba, Ana",
  dni: "11111111",
  motiveKey: "63j",
  motiveName: "Fallecimiento de familiar",
  article: "63",
  clause: "j",
  startDate: "2026-12-28",
  endDate: "2027-01-04",
  note: "Certificado presentado",
  presentFrom: null,
  inReport: true,
  ...extra,
});
const staffNovelty = (extra: Partial<StaffHrNovelty>): StaffHrNovelty => ({
  ...novelty(),
  reportDate: null,
  createdByName: "Admin",
  voidedByName: null,
  voidReason: null,
  ...extra,
});

describe("HR report content", () => {
  it("holds a novelty until the report prepared on its presentation day", () => {
    const held = novelty({ startDate: "2026-12-31", endDate: null, presentFrom: "2027-01-04" });
    expect(buildSnapshot("2027-01-02", "Resp.", [held]).rows).toEqual([]);
    expect(buildSnapshot("2027-01-03", "Resp.", [held]).rows).toHaveLength(1);
  });
  it("leaves out what is only for the agent history", () => {
    const own = novelty({ inReport: false });
    expect(buildSnapshot("2026-12-28", "Resp.", [own]).rows).toEqual([]);
    expect(
      skippedDays(
        [{ startDate: "2026-12-27", reportDate: null, inReport: false }],
        ["2026-12-26"],
        "2026-12-29",
      ),
    ).toEqual([]);
  });
  it("finds the same motive close to the dates being loaded", () => {
    const history = [
      staffNovelty({ id: "near", startDate: "2026-12-30", endDate: null }),
      staffNovelty({ id: "far", startDate: "2026-12-01", endDate: null }),
      staffNovelty({ id: "other", motiveKey: "54", startDate: "2026-12-30" }),
      staffNovelty({ id: "void", startDate: "2026-12-30", voidReason: "Error" }),
      staffNovelty({ id: "range", startDate: "2026-12-10", endDate: "2026-12-25" }),
    ];
    const load = { motiveKey: "63j", startDate: "2026-12-31", endDate: null };
    const ids = (except: string | null) =>
      nearbyNovelties(history, load, except).map(({ id }) => id);
    expect(ids(null)).toEqual(["near", "range"]);
    expect(ids("near")).toEqual(["range"]);
  });
  it("reaches 7 days on both sides, across the year", () => {
    const history = [staffNovelty({ startDate: "2026-12-31", endDate: null })];
    const count = (startDate: string, endDate: string | null = null) =>
      nearbyNovelties(history, { motiveKey: "63j", startDate, endDate }, null).length;
    expect([count("2027-01-07"), count("2027-01-08")]).toEqual([1, 0]);
    expect([count("2026-12-24"), count("2026-12-23")]).toEqual([1, 0]);
    expect([count("2026-12-10", "2026-12-24"), count("2026-12-10", "2026-12-23")]).toEqual([1, 0]);
  });
  it("does not fail while a date has a year with too many digits", () => {
    const load = (startDate: string, endDate: string | null) =>
      nearbyNovelties([staffNovelty({})], { motiveKey: "63j", startDate, endDate }, null);
    expect(load("20277-01-04", null)).toEqual([]);
    expect(load("2027-01-04", "20277-01-05")).toEqual([]);
  });
  it("writes a range as one row on its first day", () => {
    expect(buildSnapshot("2026-12-28", "Resp.", [novelty()]).rows).toEqual([
      {
        noveltyId: "n1",
        name: "Prueba, Ana",
        dni: "11111111",
        date: "2026-12-28",
        article: "Art. 63, inc. j",
        observations:
          "Fallecimiento de familiar. Del 28/12/2026 al 04/01/2027. Certificado presentado",
      },
    ]);
  });
  it("uses the motive name as the article when there is none", () => {
    const [row] = buildSnapshot("2026-12-28", "Resp.", [
      novelty({
        motiveName: "Pedido médico",
        article: null,
        clause: null,
        endDate: null,
        note: null,
      }),
    ]).rows;
    expect(row).toMatchObject({ article: "Pedido médico", observations: "" });
  });
  it("includes earlier days, leaves later ones out and sorts by date and name", () => {
    const { rows } = buildSnapshot("2026-12-28", "Resp.", [
      novelty({ id: "late", startDate: "2026-12-29" }),
      novelty({ id: "b", staffName: "Zeta, Luz" }),
      novelty({ id: "a" }),
      novelty({ id: "old", startDate: "2026-12-24", staffName: "Zeta, Luz" }),
    ]);
    expect(rows.map(({ noveltyId }) => noveltyId)).toEqual(["old", "a", "b"]);
  });
  it("detects changes after a download, whatever the order of the stored keys", () => {
    const current = buildSnapshot("2026-12-28", "Resp.", [novelty()]);
    const stored = {
      ...current,
      rows: current.rows.map((row) =>
        Object.fromEntries(Object.entries(row).reverse()),
      ) as typeof current.rows,
    };
    expect(snapshotChanged(stored, current)).toBe(false);
    expect(snapshotChanged(stored, buildSnapshot("2026-12-28", "Otra", [novelty()]))).toBe(true);
    expect(snapshotChanged(stored, buildSnapshot("2026-12-28", "Resp.", []))).toBe(true);
    expect(
      snapshotChanged(stored, buildSnapshot("2026-12-28", "Resp.", [novelty({ note: "x" })])),
    ).toBe(true);
  });
});

describe("HR labels", () => {
  it("writes dates, periods and motives", () => {
    expect(longHrDate("2026-12-28")).toBe("lunes 28 dic.");
    expect(noveltyPeriod({ startDate: "2026-03-01", endDate: "2026-03-04" })).toBe(
      "Del 01/03 al 04/03",
    );
    expect(noveltyPeriod({ startDate: "2026-03-01", endDate: null })).toBeNull();
    expect(noveltyLabel(novelty())).toBe("Art. 63, inc. j · Fallecimiento de familiar");
    expect([0, 1, 2].map(countDownloads)).toEqual([
      "Sin descargar",
      "Descargado 1 vez",
      "Descargado 2 veces",
    ]);
  });
  it("prepares the email", () => {
    const email = reportEmail(buildSnapshot("2026-12-28", "Resp.", [novelty()]));
    expect(email.subject).toBe("Parte diario Enfermería, 28/12/2026");
    expect(email.body).toContain("con 1 novedad.");
  });
});

describe("HR history", () => {
  it("lists days without a report and where they were informed", () => {
    const days = skippedDays(
      [
        { startDate: "2026-12-20", reportDate: null },
        { startDate: "2026-12-24", reportDate: "2026-12-28" },
        { startDate: "2026-12-25", reportDate: "2026-12-26" },
        { startDate: "2026-12-25", reportDate: "2026-12-26" },
        { startDate: "2026-12-27", reportDate: null },
        { startDate: "2026-12-28", reportDate: null },
      ],
      ["2026-12-26", "2026-12-24"],
      "2026-12-28",
    );
    expect(days).toEqual([
      { date: "2026-12-27", count: 1, informedIn: null },
      { date: "2026-12-25", count: 2, informedIn: "2026-12-26" },
    ]);
    expect(skippedDays([{ startDate: "2026-12-25", reportDate: null }], [], "2026-12-28")).toEqual(
      [],
    );
  });
  it("counts the calendar days of each year", () => {
    expect(daysInYear(novelty(), 2026)).toBe(4);
    expect(daysInYear(novelty(), 2027)).toBe(4);
    expect(daysInYear(novelty({ endDate: null }), 2026)).toBe(1);
    expect(daysInYear(novelty(), 2025)).toBe(0);
  });
  it("adds up a year by motive without voided novelties", () => {
    expect(
      yearTotals(
        [
          staffNovelty({}),
          staffNovelty({ startDate: "2026-03-01", endDate: null }),
          staffNovelty({ motiveKey: "14", motiveName: "Enfermedad", endDate: null }),
          staffNovelty({ voidReason: "Error", endDate: null }),
        ],
        2026,
      ),
    ).toEqual({
      days: 6,
      motives: [
        { name: "Fallecimiento de familiar", days: 5 },
        { name: "Enfermedad", days: 1 },
      ],
    });
  });
  it("offers the most used motives and drops unknown ones", () => {
    expect(
      frequentMotives(
        ["gone", "custom:1", "14"],
        [{ key: "custom:1", name: "Otro", article: null, clause: null }],
      ),
    ).toEqual(["custom:1", "14", "pedido-medico", "63j"]);
  });
});

describe("HR report list", () => {
  it("shows the event time in Argentina", () => {
    expect(displayEventTime(new Date("2026-12-29T02:14:00Z"))).toBe("28/12, 23:14");
  });
  it("joins the current day, the stored reports and the skipped days", () => {
    const snapshot = buildSnapshot("2026-12-26", "Resp.", [novelty({ startDate: "2026-12-26" })]);
    const list = reportList(
      "2026-12-28",
      4,
      [{ date: "2026-12-26", status: "pending", snapshot, events: [] }],
      [{ date: "2026-12-27", count: 2, informedIn: "2026-12-28" }],
    );
    expect(list.map(({ date, status, count }) => [date, status, count])).toEqual([
      ["2026-12-28", "pending", 4],
      ["2026-12-27", "missed", 2],
      ["2026-12-26", "missed", 1],
    ]);
    expect(reportList("2026-12-28", 0, [], [])).toEqual([]);
  });
});
