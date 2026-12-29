import { compensatoryMonthNames } from "./compensatory-export";
import { formatHistoryHours } from "./compensatory-history-view";
import { displayHrDate, noveltyPeriod } from "./hr-novelties";
import { motiveReference } from "./hr-novelty-catalog";

export const TIMELINE_PAGE = 10;

/** One thing that happened to an agent, as the database returns it. */
export type TimelineRow = {
  id: string;
  /** Argentine calendar day. */
  date: string;
} & (
  | {
      kind: "novelty";
      data: {
        name: string;
        article: string | null;
        clause: string | null;
        startDate: string;
        endDate: string | null;
      };
    }
  | {
      kind: "request" | "request_approved" | "request_rejected" | "request_cancelled";
      data: {
        hours: string;
        minutes: number | null;
        typedDate: string;
        requestedDate: string | null;
      };
    }
  | { kind: "period"; data: { year: number; month: number | null; minutes: number } }
  | { kind: "opening" | "credit" | "debit" | "reversal"; data: { minutes: number; reason: string } }
  | {
      kind: "shift" | "shift_approved" | "shift_rejected" | "shift_cancelled";
      data: { requester: string; counterpart: string; asked: boolean; guardDate: string };
    }
  | { kind: "trip" | "event"; data: { description: string | null; minutes: number | null } }
  | { kind: "replacement"; data: { minutes: number; detail: string } }
);
export type TimelineEvent = { id: string; date: string; title: string; detail: string };
export type AgentTimelinePage = { events: TimelineEvent[]; hasMore: boolean };

const day = (date: string) => displayHrDate(date, { short: true });
const typedDay = (text: string) => (/^\d{4}-\d{2}-\d{2}$/.test(text) ? day(text) : text);
const signed = (minutes: number) => formatHistoryHours(minutes, { signed: true });
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

function describe(row: TimelineRow): Pick<TimelineEvent, "title" | "detail"> {
  switch (row.kind) {
    case "novelty":
      return {
        title: row.data.name,
        detail: join(
          "Novedad",
          motiveReference(row.data) ?? "Sin artículo",
          noveltyPeriod(row.data),
        ),
      };
    case "request":
    case "request_approved":
    case "request_rejected":
    case "request_cancelled":
      return {
        title: {
          request: "Pidió un compensatorio",
          request_approved: "Compensatorio aprobado",
          request_rejected: "Compensatorio rechazado",
          request_cancelled: "Compensatorio cancelado",
        }[row.kind],
        detail: join(
          // Old requests only have what the agent typed.
          row.data.minutes ? formatHistoryHours(row.data.minutes) : row.data.hours,
          `para el ${typedDay(row.data.requestedDate ?? row.data.typedDate)}`,
        ),
      };
    case "period": {
      const { year, month, minutes } = row.data;
      const name = month ? `${compensatoryMonthNames[month - 1]!.toLowerCase()} de ${year}` : year;
      return { title: `Horas de ${name} cargadas`, detail: `${signed(minutes)} en el banco` };
    }
    case "opening":
    case "credit":
    case "debit":
    case "reversal":
      return {
        title: {
          opening: "Saldo inicial del banco",
          credit: "Horas sumadas al banco",
          debit: "Horas restadas del banco",
          reversal: "Movimiento del banco revertido",
        }[row.kind],
        detail: join(signed(row.data.minutes), row.data.reason),
      };
    case "shift":
    case "shift_approved":
    case "shift_rejected":
    case "shift_cancelled": {
      const { requester, counterpart, asked, guardDate } = row.data;
      return {
        title: {
          shift: asked ? "Pidió un cambio de guardia" : "Le pidieron un cambio de guardia",
          shift_approved: "Cambio de guardia aprobado",
          shift_rejected: "Cambio de guardia rechazado",
          shift_cancelled: "Cambio de guardia cancelado",
        }[row.kind],
        detail: `Con ${asked ? counterpart : requester} · guardia del ${day(guardDate)}`,
      };
    }
    case "trip":
    case "event":
      return {
        title: row.kind === "trip" ? "Viaje registrado" : "Evento registrado",
        detail: join(
          row.data.description,
          row.data.minutes ? formatHistoryHours(row.data.minutes) : null,
        ),
      };
    case "replacement":
      return {
        title: "Horas de reemplazo cargadas",
        detail: join(signed(row.data.minutes), row.data.detail),
      };
  }
}

/** `rows` holds one more than `limit` when there is something older. */
export function timelinePage(rows: readonly TimelineRow[], limit: number): AgentTimelinePage {
  return {
    events: rows
      .slice(0, limit)
      .map((row) => ({ id: `${row.kind}:${row.id}`, date: row.date, ...describe(row) })),
    hasMore: rows.length > limit,
  };
}
