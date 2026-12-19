import { MONTHLY_THRESHOLD_MINUTES, type PendingActivity } from "./compensatory-daily-ledger";
import type { ActivityRecord, AgentMonthView, RosterEntry } from "./daily-roster.server";
import { addOperationalDays } from "./efa-staffing-plan.date";

export type RosterNotice =
  | { kind: "missing_plan" | "unconfirmed"; date: string }
  | { kind: "over_threshold"; staffId: string; minutes: number }
  | {
      kind: "pending_activity";
      staffId: string;
      date: string;
      activityId: string;
      reason: PendingActivity["reason"];
    }
  | { kind: "compensatory_on_duty" | "overlap"; staffId: string; date: string }
  | { kind: "holiday_hours"; agents: number; minutes: number };

type NoticeInput = {
  /** First loaded date, some days before the month. */
  from: string;
  inUseSince: string | null;
  first: string;
  last: string;
  today: string;
  rosters: {
    date: string;
    status: "planned" | "confirmed";
    ended: boolean;
    entries: RosterEntry[];
  }[];
  agents: AgentMonthView[];
  activities: ActivityRecord[];
  approvedCompensatories: { staffId: string; date: string }[];
};

const onDuty = (entry: RosterEntry) => entry.kind === "guard" || entry.kind === "floating";

export function buildRosterNotices(input: NoticeInput): RosterNotice[] {
  const notices: RosterNotice[] = [];
  const rosters = [...input.rosters].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(rosters.map((roster) => [roster.date, roster]));

  // Dates before the first loaded roster are not missing: the roster was not in use yet.
  const { inUseSince } = input;
  if (inUseSince) {
    const tomorrow = addOperationalDays(input.today, 1);
    const end = tomorrow < input.last ? tomorrow : input.last;
    let date = inUseSince > input.from ? inUseSince : input.from;
    for (; date <= end; date = addOperationalDays(date, 1)) {
      const roster = byDate.get(date);
      if (!roster) notices.push({ kind: "missing_plan", date });
      else if (roster.status === "planned" && roster.ended)
        notices.push({ kind: "unconfirmed", date });
    }
  }

  const activities = new Map(input.activities.map((activity) => [activity.id, activity]));
  for (const { staffId, confirmed, projected } of input.agents) {
    if (confirmed && confirmed.excessMinutes > 0)
      notices.push({
        kind: "over_threshold",
        staffId,
        minutes: confirmed.guardMinutes - MONTHLY_THRESHOLD_MINUTES,
      });
    for (const { activityId, reason } of projected.pending)
      notices.push({
        kind: "pending_activity",
        staffId,
        date: activities.get(activityId)!.date,
        activityId,
        reason,
      });
  }

  const onHoliday = input.agents.flatMap(({ confirmed }) => confirmed?.holidayMinutes || []);
  if (onHoliday.length)
    notices.push({
      kind: "holiday_hours",
      agents: onHoliday.length,
      minutes: onHoliday.reduce((sum, minutes) => sum + minutes, 0),
    });

  for (const { staffId, date } of input.approvedCompensatories)
    if (byDate.get(date)?.entries.some((entry) => entry.staffId === staffId && onDuty(entry)))
      notices.push({ kind: "compensatory_on_duty", staffId, date });

  // Compared in absolute time: a guard that runs late can overlap one of the next date.
  const guards = rosters.flatMap((roster) =>
    roster.entries
      .filter((entry) => entry.kind === "guard")
      .map((entry) => {
        const midnight = Date.parse(`${roster.date}T00:00:00Z`) / 60_000;
        return {
          staffId: entry.staffId,
          date: roster.date,
          start: midnight + entry.startMinute!,
          end: midnight + entry.endMinute!,
        };
      }),
  );
  const overlaps = new Map<string, RosterNotice>();
  guards.forEach((a, index) => {
    for (const b of guards.slice(index + 1)) {
      if (a.staffId !== b.staffId || a.start >= b.end || b.start >= a.end) continue;
      if (b.date < input.first || b.date > input.last) continue;
      overlaps.set(`${b.staffId}:${b.date}`, {
        kind: "overlap",
        staffId: b.staffId,
        date: b.date,
      });
    }
  });
  return [...notices, ...overlaps.values()];
}
