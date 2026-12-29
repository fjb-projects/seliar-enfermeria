import { addOperationalDays } from "./efa-staffing-plan.date";
import { findCatalogMotive, motiveReference, type HrMotive } from "./hr-novelty-catalog";

export const HR_REPORT_AREA = "Enfermería";

export type HrNovelty = {
  id: string;
  version: number;
  staffId: string;
  staffName: string;
  dni: string;
  motiveKey: string;
  motiveName: string;
  article: string | null;
  clause: string | null;
  startDate: string;
  /** Last day of a range, or null for a single day. */
  endDate: string | null;
  note: string | null;
};
export type StaffHrNovelty = HrNovelty & {
  /** Date of the sent report that informed it, or null while it is open. */
  reportDate: string | null;
  createdByName: string;
  voidedByName: string | null;
  voidReason: string | null;
};

/** One line of the sheet, exactly as HR reads it. */
export type HrReportRow = {
  noveltyId: string;
  name: string;
  dni: string;
  date: string;
  article: string;
  observations: string;
};
/** The stored copy of a report. The Excel file is always rebuilt from it. */
export type HrReportSnapshot = {
  date: string;
  area: string;
  responsible: string;
  rows: HrReportRow[];
};
export type HrReportStatus = "pending" | "sent";
export type HrReportEvent = {
  id: string;
  action: "downloaded" | "sent" | "reopened";
  actorName: string;
  occurredAt: Date;
};
export type HrReportView = {
  date: string;
  status: HrReportStatus;
  snapshot: HrReportSnapshot;
  /** Oldest first. */
  events: HrReportEvent[];
};
export type SkippedHrDay = {
  date: string;
  count: number;
  /** Report that ended up informing them, when it is only one. */
  informedIn: string | null;
};

/** "2026-12-28" -> "28/12/2026"; short leaves out the year. */
export function displayHrDate(date: string, { short = false } = {}) {
  const [year, month, day] = date.split("-");
  return short ? `${day}/${month}` : `${day}/${month}/${year}`;
}

const weekday = new Intl.DateTimeFormat("es-AR", { weekday: "long", timeZone: "UTC" });
const months = "ene. feb. mar. abr. may. jun. jul. ago. sep. oct. nov. dic.".split(" ");
/** "28 dic." */
export function dayAndMonth(date: string) {
  const [, month, day] = date.split("-").map(Number);
  return `${day} ${months[month! - 1]}`;
}
/** "lunes 28 dic." */
export const longHrDate = (date: string) =>
  `${weekday.format(new Date(`${date}T12:00:00Z`))} ${dayAndMonth(date)}`;

export const reportTitle = (date: string) => `Parte del ${longHrDate(date)}`;

export const isValidRange = (startDate: string, endDate: string | null) =>
  endDate === null || endDate > startDate;

export function noveltyPeriod({ startDate, endDate }: Pick<HrNovelty, "startDate" | "endDate">) {
  if (!endDate) return null;
  // The year only matters when the range crosses into another one.
  const short = startDate.slice(0, 4) === endDate.slice(0, 4);
  return `Del ${displayHrDate(startDate, { short })} al ${displayHrDate(endDate, { short })}`;
}

/** Article first, for lists: "Art. 63, inc. j · Fallecimiento de familiar". */
export function motiveLabel(motive: Pick<HrMotive, "name" | "article" | "clause">) {
  const reference = motiveReference(motive);
  return reference ? `${reference} · ${motive.name}` : motive.name;
}

export const noveltyLabel = ({
  motiveName: name,
  article,
  clause,
}: Pick<HrNovelty, "motiveName" | "article" | "clause">) => motiveLabel({ name, article, clause });

export function toReportRow(novelty: Omit<HrNovelty, "version" | "staffId">): HrReportRow {
  const reference = motiveReference(novelty);
  return {
    noveltyId: novelty.id,
    name: novelty.staffName,
    dni: novelty.dni,
    date: novelty.startDate,
    article: reference ?? novelty.motiveName,
    // Without an article the motive already fills that column.
    observations: [reference && novelty.motiveName, noveltyPeriod(novelty), novelty.note]
      .filter(Boolean)
      .join(". "),
  };
}

export function buildSnapshot(
  date: string,
  responsible: string,
  novelties: readonly HrNovelty[],
): HrReportSnapshot {
  const rows = novelties
    .filter((novelty) => novelty.startDate <= date)
    .sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) || a.staffName.localeCompare(b.staffName, "es"),
    )
    .map(toReportRow);
  return { date, area: HR_REPORT_AREA, responsible, rows };
}

const rowKeys = ["noveltyId", "name", "dni", "date", "article", "observations"] as const;
/** Field by field, because the database does not keep the order of the JSON keys. */
export const sameRow = (a: HrReportRow, b: HrReportRow) =>
  rowKeys.every((key) => a[key] === b[key]);

/** Whether the file of `downloaded` is no longer what the report says now. */
export function snapshotChanged(downloaded: HrReportSnapshot, current: HrReportSnapshot) {
  return (
    downloaded.responsible !== current.responsible ||
    downloaded.rows.length !== current.rows.length ||
    downloaded.rows.some((row, index) => !sameRow(row, current.rows[index]!))
  );
}

/** Days with novelties that never had a sent report of their own, newest first. */
export function skippedDays(
  novelties: readonly { startDate: string; reportDate: string | null }[],
  reportDates: readonly string[],
  before: string,
): SkippedHrDay[] {
  const first = [...reportDates].sort()[0];
  if (!first) return [];
  const known = new Set(reportDates);
  const days = new Map<string, (string | null)[]>();
  for (const { startDate, reportDate } of novelties) {
    if (startDate <= first || startDate >= before || known.has(startDate)) continue;
    days.set(startDate, [...(days.get(startDate) ?? []), reportDate]);
  }
  return [...days]
    .map(([date, reports]) => ({
      date,
      count: reports.length,
      informedIn: new Set(reports).size === 1 ? reports[0]! : null,
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Calendar days of a novelty that fall in one year. */
export function daysInYear(
  { startDate, endDate }: Pick<HrNovelty, "startDate" | "endDate">,
  year: number,
) {
  const start = startDate < `${year}-01-01` ? `${year}-01-01` : startDate;
  const last = endDate ?? startDate;
  const end = last > `${year}-12-31` ? `${year}-12-31` : last;
  if (end < start) return 0;
  return (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
}

/** Days by motive in a year, most used first. Voided novelties do not count. */
export function yearTotals(novelties: readonly StaffHrNovelty[], year: number) {
  const totals = new Map<string, { name: string; days: number }>();
  for (const novelty of novelties) {
    const days = novelty.voidReason ? 0 : daysInYear(novelty, year);
    if (!days) continue;
    const total = totals.get(novelty.motiveKey) ?? { name: novelty.motiveName, days: 0 };
    totals.set(novelty.motiveKey, { ...total, days: total.days + days });
  }
  const motives = [...totals.values()].sort((a, b) => b.days - a.days);
  return { days: motives.reduce((sum, { days }) => sum + days, 0), motives };
}

const DEFAULT_FREQUENT = ["pedido-medico", "63j", "64a", "54"];
/** The four motives to offer first: the most used, completed with usual ones. */
export function frequentMotives(used: readonly string[], custom: readonly HrMotive[]) {
  const known = (key: string) => findCatalogMotive(key) ?? custom.find((item) => item.key === key);
  return [...new Set([...used, ...DEFAULT_FREQUENT])].filter(known).slice(0, 4);
}

/** "a día vencido": each report closes the day before. */
export const reportDateFor = (today: string) => addOperationalDays(today, -1);

export const countNovelties = (count: number) =>
  `${count} ${count === 1 ? "novedad" : "novedades"}`;
export const countDownloads = (count: number) =>
  count ? `Descargado ${count} ${count === 1 ? "vez" : "veces"}` : "Sin descargar";

export type ReportEmailSource = { date: string; area: string; rows: readonly unknown[] };
export function reportEmail(snapshot: ReportEmailSource) {
  const date = displayHrDate(snapshot.date);
  return {
    subject: `Parte diario ${snapshot.area}, ${date}`,
    body: `Buenos días. Adjunto el parte diario del área ${snapshot.area} correspondiente al ${date}, con ${countNovelties(snapshot.rows.length)}.`,
  };
}

const eventTime = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "America/Argentina/Buenos_Aires",
});
/** "28/12, 08:14" */
export const displayEventTime = (date: Date) => eventTime.format(date);

export type HrReportListItem = {
  date: string;
  count: number;
  status: HrReportStatus | "missed";
  downloads: number;
  informedIn: string | null;
  /** Null for a day that was never downloaded. */
  report: HrReportView | null;
};

/** Every day in one list, newest first: the current one, the stored ones and the skipped ones. */
export function reportList(
  reportDate: string,
  openCount: number,
  reports: readonly HrReportView[],
  skipped: readonly SkippedHrDay[],
): HrReportListItem[] {
  const items: HrReportListItem[] = reports.map((report) => {
    const current = report.date === reportDate;
    return {
      date: report.date,
      count: current && report.status === "pending" ? openCount : report.snapshot.rows.length,
      status: report.status === "pending" && !current ? "missed" : report.status,
      downloads: report.events.filter(({ action }) => action === "downloaded").length,
      informedIn: null,
      report,
    };
  });
  if (openCount && !reports.some(({ date }) => date === reportDate))
    items.push({
      date: reportDate,
      count: openCount,
      status: "pending",
      downloads: 0,
      informedIn: null,
      report: null,
    });
  items.push(
    ...skipped.map((day) => ({
      ...day,
      status: "missed" as const,
      downloads: 0,
      report: null,
    })),
  );
  return items.sort((a, b) => b.date.localeCompare(a.date));
}

export const failure = (error: unknown) =>
  error instanceof Error && error.message
    ? error.message
    : "No se pudo guardar. Vuelve a intentarlo.";
