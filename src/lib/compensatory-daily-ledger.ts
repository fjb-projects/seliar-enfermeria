/**
 * Monthly compensatory ledger, computed from the daily rosters. Pure: no database access.
 * Times are minutes from the midnight that starts the entry's own date, so a guard from 7:00 to
 * 7:00 of the next day goes from 420 to 1860.
 */

const HOUR = 60;
const DAY = 24 * HOUR;
/** Monthly guard hours above this threshold generate compensatory hours, for every agent. */
export const MONTHLY_THRESHOLD_MINUTES = 160 * HOUR;
const EVENT_DEFAULT_MINUTES = 6 * HOUR;

export type RosterEntryKind = "guard" | "floating" | "leave" | "compensatory";

export type LedgerEntry = {
  date: string;
  staffId: string;
  kind: RosterEntryKind;
  unit: string | null;
  startMinute: number | null;
  endMinute: number | null;
};

export type LedgerActivity = {
  id: string;
  staffId: string;
  date: string;
  kind: "trip" | "event";
  /** Hours typed for a trip, in minutes; null for an event or a trip still without hours. */
  minutes: number | null;
  startMinute: number | null;
  endMinute: number | null;
};

export type MonthlyLedgerInput = {
  year: number;
  month: number;
  /** Must include the last date of the previous month and the first dates of the next one. */
  entries: LedgerEntry[];
  /** Guards that do not count, but that a trip or event may overlap (still unconfirmed). */
  uncountedEntries?: LedgerEntry[];
  /** Must include the last date of the previous month. */
  activities: LedgerActivity[];
  holidays: string[];
};

export type PendingActivity = { activityId: string; reason: "hours" | "guard_overlap" };

export type AgentLedger = {
  staffId: string;
  guardMinutes: number;
  excessMinutes: number;
  holidayMinutes: number;
  tripMinutes: number;
  eventMinutes: number;
  generatedMinutes: number;
  credited: { activityId: string; minutes: number }[];
  pending: PendingActivity[];
};

type Interval = readonly [start: number, end: number];

const midnight = (date: string) => Date.parse(`${date}T00:00:00.000Z`) / 60_000;
const total = (intervals: Interval[]) =>
  intervals.reduce((sum, [start, end]) => sum + end - start, 0);

function merge(intervals: Interval[]): Interval[] {
  const merged: [number, number][] = [];
  for (const [start, end] of [...intervals].sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

function clip(intervals: Interval[], [from, to]: Interval): Interval[] {
  return intervals
    .map(([start, end]): Interval => [Math.max(start, from), Math.min(end, to)])
    .filter(([start, end]) => start < end);
}

/** A floating guard does not count when the agent has a guard in a unit on the same date. */
function countsAsDuty(entry: LedgerEntry, entries: LedgerEntry[]) {
  return (
    entry.kind === "guard" ||
    (entry.kind === "floating" &&
      !entries.some((other) => other.kind === "guard" && other.date === entry.date))
  );
}

/** Time on duty of one agent, merged so that no stretch counts twice. */
function dutyIntervals(entries: LedgerEntry[]): Interval[] {
  return merge(
    entries.flatMap((entry): Interval[] => {
      if (!countsAsDuty(entry, entries) || entry.startMinute === null || entry.endMinute === null)
        return [];
      const day = midnight(entry.date);
      return [[day + entry.startMinute, day + entry.endMinute]];
    }),
  );
}

/** On-duty minutes each guard adds to one agent, in date order; their sum counts no stretch twice. */
export function guardContributions<T extends LedgerEntry>(entries: T[]) {
  let covered = -Infinity;
  return entries
    .flatMap((entry) => {
      if (entry.startMinute === null || entry.endMinute === null) return [];
      const day = midnight(entry.date);
      return [{ entry, start: day + entry.startMinute, end: day + entry.endMinute }];
    })
    .filter(({ entry }) => countsAsDuty(entry, entries))
    .sort((a, b) => a.start - b.start || b.end - a.end)
    .map(({ entry, start, end }) => {
      const minutes = Math.max(0, end - Math.max(start, covered));
      covered = Math.max(covered, end);
      return { entry, minutes };
    });
}

const fixedMinutes = ({ kind, minutes }: LedgerActivity) =>
  kind === "trip" ? minutes! : EVENT_DEFAULT_MINUTES;

/** Last minute, from the midnight of its date, in which a trip or event can overlap a guard. */
export function activityEndMinute(activity: LedgerActivity): number {
  const { startMinute, endMinute } = activity;
  if (startMinute === null) return DAY;
  if (endMinute !== null) return endMinute;
  const known = activity.kind === "event" || activity.minutes !== null;
  return startMinute + (known ? fixedMinutes(activity) : 0);
}

/**
 * Minutes to credit, or null when an event's overlap with the own guard cannot be known.
 * A trip credits its typed hours as they are: the administrator already counted any overlap.
 */
function creditedMinutes(activity: LedgerActivity, duty: Interval[]) {
  if (activity.kind === "trip") return activity.minutes!;
  const day = midnight(activity.date);
  const { startMinute: start, endMinute: end } = activity;
  if (start !== null && end !== null) {
    const window: Interval = [day + start, day + end];
    return end - start - total(clip(duty, window));
  }
  const window: Interval =
    start === null ? [day, day + DAY] : [day + start, day + start + EVENT_DEFAULT_MINUTES];
  return clip(duty, window).length ? null : EVENT_DEFAULT_MINUTES;
}

export function computeMonthlyLedger(input: MonthlyLedgerInput): AgentLedger[] {
  const month: Interval = [
    Date.UTC(input.year, input.month - 1, 1) / 60_000,
    Date.UTC(input.year, input.month, 1) / 60_000,
  ];
  // A trip belongs to the month in which it leaves, also in the small hours after the last date.
  const leavesInMonth = ({ date, startMinute }: LedgerActivity) => {
    const departure = midnight(date) + (startMinute ?? 0);
    return departure >= month[0] && departure < month[1];
  };
  const holidays = [...new Set(input.holidays)];
  const staffIds = [
    ...new Set([...input.entries, ...input.activities].map((item) => item.staffId)),
  ].sort();

  return staffIds.flatMap((staffId): AgentLedger[] => {
    const own = (entries: LedgerEntry[]) => entries.filter((entry) => entry.staffId === staffId);
    const inMonth = clip(dutyIntervals(own(input.entries)), month);
    const duty = dutyIntervals(own([...input.entries, ...(input.uncountedEntries ?? [])]));
    const activities = input.activities.filter(
      (activity) => activity.staffId === staffId && leavesInMonth(activity),
    );
    if (!inMonth.length && !activities.length) return [];

    const guardMinutes = total(inMonth);
    const excessMinutes = Math.max(0, guardMinutes - MONTHLY_THRESHOLD_MINUTES);
    const holidayMinutes = holidays.reduce((sum, date) => {
      const day = midnight(date);
      return sum + total(clip(inMonth, [day, day + DAY]));
    }, 0);

    const totals = { trip: 0, event: 0 };
    const credited: AgentLedger["credited"] = [];
    const pending: PendingActivity[] = [];
    for (const activity of activities) {
      if (activity.kind === "trip" && activity.minutes === null) {
        pending.push({ activityId: activity.id, reason: "hours" });
        continue;
      }
      const minutes = creditedMinutes(activity, duty);
      if (minutes === null) pending.push({ activityId: activity.id, reason: "guard_overlap" });
      else {
        totals[activity.kind] += minutes;
        credited.push({ activityId: activity.id, minutes });
      }
    }

    return [
      {
        staffId,
        guardMinutes,
        excessMinutes,
        holidayMinutes,
        tripMinutes: totals.trip,
        eventMinutes: totals.event,
        generatedMinutes: excessMinutes + holidayMinutes + totals.trip + totals.event,
        credited,
        pending,
      },
    ];
  });
}
