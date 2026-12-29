import { sql } from "drizzle-orm";
import { getDatabase } from "../db/index.server";
import { timelinePage, type AgentTimelinePage, type TimelineRow } from "./agent-timeline";

type Database = ReturnType<typeof getDatabase>;

/**
 * Newest events of an agent from every workspace, in one query. Each branch gives a sortable
 * moment, the Argentine day and the data of its text. Voided or reversed records stay out,
 * except the reversal of the bank, which changes the balance.
 */
export async function readAgentTimeline(
  { staffId, limit }: { staffId: string; limit: number },
  database: Database = getDatabase(),
): Promise<AgentTimelinePage> {
  const local = (column: string) =>
    sql.raw(`to_char(${column} at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD')`);
  /** Noon of a plain date, to sort it among moments. */
  const noon = (column: string) =>
    sql.raw(`((${column} || ' 12:00')::timestamp at time zone 'America/Argentina/Buenos_Aires')`);
  const requestData = sql`jsonb_build_object('hours', hours, 'minutes', requested_minutes, 'typedDate', compensatory_date, 'requestedDate', requested_date)`;
  const shiftData = sql`jsonb_build_object('requester', requester_name, 'counterpart', counterpart_name, 'asked', requester_staff_id = ${staffId}::uuid, 'guardDate', guard_date)`;
  const shiftAgent = sql`(requester_staff_id = ${staffId}::uuid or counterpart_staff_id = ${staffId}::uuid)`;

  const result = await database.execute(sql`
    select id, kind, date, data from (
      select id::text, 'novelty' as kind, ${noon("start_date")} as moment, start_date as date,
        jsonb_build_object('name', motive_name, 'article', article, 'clause', clause, 'startDate', start_date, 'endDate', end_date) as data
      from hr_novelty where staff_id = ${staffId}::uuid and voided_at is null
      union all
      select id::text, 'request', created_at, ${local("created_at")}, ${requestData}
      from compensatory_request where staff_id = ${staffId}::uuid
      union all
      select id::text, case when phase = 'rejected' then 'request_rejected' else 'request_approved' end,
        decision_at, ${local("decision_at")}, ${requestData}
      from compensatory_request where staff_id = ${staffId}::uuid and decision_at is not null
      union all
      select id::text, 'request_cancelled', cancelled_at, ${local("cancelled_at")}, ${requestData}
      from compensatory_request where staff_id = ${staffId}::uuid and cancelled_at is not null
      union all
      select id::text, 'period', created_at, ${local("created_at")},
        jsonb_build_object('year', year, 'month', month, 'minutes',
          coalesce(annual_net_minutes, coalesce(generated_minutes, 0) - coalesce(external_taken_minutes, 0)))
      from compensatory_period where staff_id = ${staffId}::uuid and status = 'active'
      union all
      select id::text, kind, created_at, ${local("created_at")},
        jsonb_build_object('minutes', minutes, 'reason', reason)
      from compensatory_ledger
      where staff_id = ${staffId}::uuid and compensatory_period_id is null
        and kind in ('opening', 'credit', 'debit', 'reversal')
      union all
      select id::text, 'shift', created_at, ${local("created_at")}, ${shiftData}
      from shift_change_request where ${shiftAgent}
      union all
      select id::text, case when phase = 'rejected' then 'shift_rejected' else 'shift_approved' end,
        decision_at, ${local("decision_at")}, ${shiftData}
      from shift_change_request where ${shiftAgent} and decision_at is not null
      union all
      select id::text, 'shift_cancelled', cancelled_at, ${local("cancelled_at")}, ${shiftData}
      from shift_change_request where ${shiftAgent} and cancelled_at is not null
      union all
      select id::text, kind, ${noon("date")}, date,
        jsonb_build_object('description', description, 'minutes', minutes)
      from staff_extra_activity where staff_id = ${staffId}::uuid and status = 'active'
      union all
      select id::text, 'replacement', created_at, ${local("created_at")},
        jsonb_build_object('minutes', minutes, 'detail', detail)
      from replacement_hours_entry where staff_id = ${staffId}::uuid and voided_at is null
    ) as events
    order by moment desc, kind desc, id
    limit ${limit + 1}
  `);
  return timelinePage(result.rows as TimelineRow[], limit);
}
