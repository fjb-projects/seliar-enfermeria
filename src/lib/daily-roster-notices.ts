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
  | { kind: "compensatory_on_duty" | "overlap"; staffId: string; date: string };

type NoticeInput = {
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
  const start = rosters[0]?.date;
  if (start) {
    const tomorrow = addOperationalDays(input.today, 1);
    const end = tomorrow < input.last ? tomorrow : input.last;
    let date = start > input.first ? start : input.first;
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

  for (const { staffId, date } of input.approvedCompensatories)
    if (byDate.get(date)?.entries.some((entry) => entry.staffId === staffId && onDuty(entry)))
      notices.push({ kind: "compensatory_on_duty", staffId, date });

  for (const roster of rosters) {
    if (roster.date < input.first || roster.date > input.last) continue;
    const guards = roster.entries.filter((entry) => entry.kind === "guard");
    const overlapping = new Set(
      guards.flatMap((a, index) =>
        guards
          .slice(index + 1)
          .filter(
            (b) =>
              a.staffId === b.staffId &&
              a.startMinute! < b.endMinute! &&
              b.startMinute! < a.endMinute!,
          )
          .map(() => a.staffId),
      ),
    );
    for (const staffId of overlapping)
      notices.push({ kind: "overlap", staffId, date: roster.date });
  }
  return notices;
}
