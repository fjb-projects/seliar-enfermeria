import { createFileRoute } from "@tanstack/react-router";
import { DailyRosterWorkspace } from "@/components/DailyRosterWorkspace";
import { getArgentinaToday } from "@/lib/compensatory-hours-workflow";
import { getRosterMonth } from "@/lib/daily-roster.functions";

export const Route = createFileRoute("/coordinacion/parte-diario")({
  loader: async () => {
    const [year, month] = getArgentinaToday().split("-").map(Number);
    return { month: await getRosterMonth({ data: { year: year!, month: month! } }) };
  },
  component: DailyRosterPage,
});

function DailyRosterPage() {
  const { month } = Route.useLoaderData();
  return <DailyRosterWorkspace initialMonth={month} />;
}
