import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AgentLedger } from "@/lib/compensatory-daily-ledger";
import { formatHours } from "@/lib/daily-roster-draft";
import type { RosterMonthView } from "@/lib/daily-roster.server";

const monthNames = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const concepts = [
  ["guardMinutes", "Guardia"],
  ["excessMinutes", "Excedente"],
  ["holidayMinutes", "Feriado"],
  ["tripMinutes", "Viajes"],
  ["eventMinutes", "Eventos"],
  ["generatedMinutes", "Generado"],
] as const satisfies readonly (readonly [keyof AgentLedger, string])[];

/** Month heading with its previous and next buttons. */
export function RosterMonthNav({
  year,
  month,
  headingId,
  busy,
  onOpenMonth,
}: {
  year: number;
  month: number;
  headingId: string;
  busy: boolean;
  onOpenMonth: (year: number, month: number) => void;
}) {
  const move = (offset: number) => {
    const target = new Date(Date.UTC(year, month - 1 + offset, 1));
    onOpenMonth(target.getUTCFullYear(), target.getUTCMonth() + 1);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-11"
        aria-label="Mes anterior"
        disabled={busy || (year === 2026 && month === 1)}
        onClick={() => move(-1)}
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
      </Button>
      <h3 id={headingId} className="min-w-40 text-center text-base font-semibold">
        {monthNames[month - 1]} {year}
      </h3>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-11"
        aria-label="Mes siguiente"
        disabled={busy}
        onClick={() => move(1)}
      >
        <ChevronRight aria-hidden="true" className="size-4" />
      </Button>
    </div>
  );
}

export function DailyRosterMonth({
  view,
  name,
  busy,
  onOpenMonth,
}: {
  view: RosterMonthView;
  name: (staffId: string) => string;
  busy: boolean;
  onOpenMonth: (year: number, month: number) => void;
}) {
  const confirmedDays = view.days.filter((day) => day.status === "confirmed").length;
  const agents = [...view.agents].sort((a, b) =>
    name(a.staffId).localeCompare(name(b.staffId), "es"),
  );
  return (
    <section aria-labelledby="roster-month-heading" className="space-y-3">
      <RosterMonthNav
        year={view.year}
        month={view.month}
        headingId="roster-month-heading"
        busy={busy}
        onOpenMonth={onOpenMonth}
      />
      <p className="max-w-[70ch] text-sm text-muted-foreground">
        Cuenta {confirmedDays} {confirmedDays === 1 ? "día confirmado" : "días confirmados"} de{" "}
        {view.days.length} {view.days.length === 1 ? "cargado" : "cargados"}. Es provisorio: no
        modifica el saldo de compensatorios. La última columna incluye también lo previsto.
      </p>
      {agents.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-sm text-muted-foreground">
          Todavía no hay guardias, viajes ni eventos en este mes. Cargá el primer día en la pestaña
          Día.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs">
              <tr>
                <th scope="col" className="p-2 text-left">
                  Agente
                </th>
                {concepts.map(([key, label]) => (
                  <th key={key} scope="col" className="whitespace-nowrap p-2 text-right">
                    {label}
                  </th>
                ))}
                <th scope="col" className="whitespace-nowrap p-2 text-right">
                  Generado con lo previsto
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {agents.map(({ staffId, confirmed, projected }) => (
                <tr key={staffId}>
                  <th scope="row" className="p-2 text-left font-medium">
                    {name(staffId)}
                    {projected.pending.length > 0 && (
                      <span className="block text-xs font-normal text-destructive">
                        {projected.pending.length === 1
                          ? "1 viaje o evento pendiente"
                          : `${projected.pending.length} viajes o eventos pendientes`}
                      </span>
                    )}
                  </th>
                  {concepts.map(([key]) => {
                    const minutes = confirmed?.[key] ?? 0;
                    return (
                      <td
                        key={key}
                        className={`whitespace-nowrap p-2 text-right tabular-nums ${
                          minutes === 0
                            ? "text-muted-foreground"
                            : key === "generatedMinutes"
                              ? "font-semibold"
                              : ""
                        }`}
                      >
                        {formatHours(minutes)}
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap p-2 text-right tabular-nums text-muted-foreground">
                    {formatHours(projected.generatedMinutes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
