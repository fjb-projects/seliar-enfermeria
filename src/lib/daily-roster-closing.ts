import type { AgentLedger } from "./compensatory-daily-ledger";
import {
  PERIOD_DETAIL_KIND,
  type PeriodDetail,
  type PeriodDetailItem,
} from "./compensatory-period-import";
import type { ActivityRecord, DestinationRecord } from "./daily-roster.server";

const MAX_REASON_LENGTH = 1000;
const hours = (minutes: number) => Math.round((minutes / 60) * 10_000) / 10_000;

/** Breakdown stored with the period, in the same format as the imported months. */
export function buildClosingReason(input: {
  year: number;
  month: number;
  ledger: AgentLedger;
  externalTakenMinutes: number;
  activities: ActivityRecord[];
  destinations: DestinationRecord[];
}): string {
  const { year, month, ledger, externalTakenMinutes } = input;
  const activities = new Map(input.activities.map((activity) => [activity.id, activity]));
  const destinations = new Map(input.destinations.map((item) => [item.id, item.name]));
  const monthText = String(month).padStart(2, "0");
  const trips = ledger.credited
    .filter((item) => item.minutes > 0)
    .map(({ activityId, minutes }): PeriodDetailItem => {
      const activity = activities.get(activityId)!;
      const place = destinations.get(activity.destinationId ?? "") ?? activity.description ?? "";
      return [`${activity.date.slice(8)}/${activity.date.slice(5, 7)}`, place, hours(minutes)];
    });
  const detail: PeriodDetail = {
    kind: PERIOD_DETAIL_KIND,
    period: `${year}-${monthText}`,
    status: "closed",
    workedHours: hours(ledger.guardMinutes),
    excessHours: hours(ledger.excessMinutes),
    holidayHours: hours(ledger.holidayMinutes),
    tripHours: hours(ledger.tripMinutes),
    ...(ledger.eventMinutes ? { eventHours: hours(ledger.eventMinutes) } : {}),
    trips,
    taken: externalTakenMinutes
      ? [[`${monthText}/${year}`, "fuera de la app", hours(externalTakenMinutes)]]
      : [],
    takenHours: hours(externalTakenMinutes),
    netHours: hours(ledger.generatedMinutes - externalTakenMinutes),
    note: "Cierre desde el parte diario",
  };
  const reason = JSON.stringify(detail);
  // A long list stays in the roster itself: the totals always fit.
  return reason.length <= MAX_REASON_LENGTH
    ? reason
    : JSON.stringify({ ...detail, trips: [], tripsOmitted: true });
}
