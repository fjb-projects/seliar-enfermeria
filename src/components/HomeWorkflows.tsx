import { Link } from "@tanstack/react-router";
import { ArrowLeftRight, CalendarDays, ChevronRight, ClockPlus, HeartPulse } from "lucide-react";
import { SipsalQuickAccess } from "@/components/SipsalQuickAccess";

const workflows = [
  { to: "/horarios", title: "Horarios de guardia", icon: CalendarDays },
  { to: "/cambio-guardia", title: "Cambio de guardia", icon: ArrowLeftRight },
  { to: "/compensatorio", title: "Compensatorio", icon: ClockPlus },
  { to: "/lao", title: "Solicitud de LAO", icon: HeartPulse },
] as const;

/** "Gestiones" list of the home. */
export function HomeWorkflows() {
  return (
    <section aria-labelledby="home-workflows-title">
      <h2 id="home-workflows-title" className="font-display text-2xl font-bold">
        Gestiones
      </h2>
      <div className="mt-3">
        <SipsalQuickAccess variant="home" />
      </div>
      <ul className="mt-2 divide-y divide-border">
        {workflows.map(({ to, title, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex min-h-14 items-center gap-3 px-1 py-2 font-display text-lg font-bold transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none"
            >
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1">{title}</span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
