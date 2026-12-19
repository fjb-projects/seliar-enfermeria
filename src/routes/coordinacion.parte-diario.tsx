import { createFileRoute } from "@tanstack/react-router";
import { DailyRosterWorkspace } from "@/components/DailyRosterWorkspace";
import { getArgentinaToday } from "@/lib/compensatory-hours-workflow";
import { getRosterMonth } from "@/lib/daily-roster.functions";
import { addOperationalDays } from "@/lib/efa-staffing-plan.date";

export const Route = createFileRoute("/coordinacion/parte-diario")({
  loader: async () => {
    // The page opens on tomorrow's plan, which can already belong to the next month.
    const [year, month] = addOperationalDays(getArgentinaToday(), 1).split("-").map(Number);
    return { month: await getRosterMonth({ data: { year: year!, month: month! } }) };
  },
  component: DailyRosterPage,
});

function DailyRosterPage() {
  const { month } = Route.useLoaderData();
  return <DailyRosterWorkspace initialMonth={month} />;
}
