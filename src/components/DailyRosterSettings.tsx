import { useState, type FormEvent } from "react";
import type { DailyRosterApi, RunWrite } from "@/components/DailyRosterWorkspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDay } from "@/lib/daily-roster-draft";
import type { HolidayRecord, RosterMonthView } from "@/lib/daily-roster.server";

export function DailyRosterSettings(props: {
  view: RosterMonthView;
  api: DailyRosterApi;
  busy: boolean;
  run: RunWrite;
}) {
  return (
    <div className="max-w-3xl">
      <Holidays {...props} />
    </div>
  );
}

type SectionProps = Parameters<typeof DailyRosterSettings>[0];

function Holidays({ view, api, busy, run }: SectionProps) {
  const [date, setDate] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<HolidayRecord["kind"]>("holiday");

  async function add(event: FormEvent) {
    event.preventDefault();
    const data = { date, name: title.trim(), kind };
    const ok = await run(
      "holiday",
      data,
      (clientOperationId) => api.addHoliday({ data: { ...data, clientOperationId } }),
      `Feriado del ${formatDay(date)} agregado.`,
    );
    if (ok) {
      setDate("");
      setTitle("");
    }
  }

  async function remove(holiday: HolidayRecord) {
    if (
      !window.confirm(`¿Quitar ${holiday.name} (${formatDay(holiday.date)})? El mes se recalcula.`)
    )
      return;
    const data = { id: holiday.id };
    await run(
      `remove-holiday:${holiday.id}`,
      data,
      (clientOperationId) => api.removeHoliday({ data: { ...data, clientOperationId } }),
      `Feriado del ${formatDay(holiday.date)} quitado.`,
    );
  }

  return (
    <section aria-labelledby="roster-holidays-heading" className="space-y-3">
      <div>
        <h3 id="roster-holidays-heading" className="text-base font-semibold">
          Feriados de {view.year}
        </h3>
        <p className="max-w-[70ch] text-sm text-muted-foreground">
          Cada hora de guardia dentro de estas fechas suma una hora. Los días no laborables cuentan
          igual.
        </p>
      </div>
      {view.holidays.length > 0 && (
        <ul className="divide-y rounded-lg border bg-card text-sm">
          {view.holidays.map((holiday) => (
            <li key={holiday.id} className="flex items-center gap-3 px-3 py-1.5">
              <span className="w-12 tabular-nums">{formatDay(holiday.date)}</span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{holiday.name}</span>
                {holiday.kind === "non_working" && (
                  <span className="text-muted-foreground"> · No laborable</span>
                )}
              </span>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                disabled={busy}
                aria-label={`Quitar ${holiday.name}`}
                onClick={() => void remove(holiday)}
              >
                Quitar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(event) => void add(event)} className="flex flex-wrap items-end gap-3">
        <div className="w-44 space-y-1.5">
          <label htmlFor="holiday-date" className="text-sm font-medium">
            Fecha
          </label>
          <Input
            id="holiday-date"
            type="date"
            className="min-h-11"
            required
            value={date}
            disabled={busy}
            onChange={(event) => setDate(event.currentTarget.value)}
          />
        </div>
        <div className="min-w-48 flex-1 space-y-1.5">
          <label htmlFor="holiday-name" className="text-sm font-medium">
            Nombre
          </label>
          <Input
            id="holiday-name"
            className="min-h-11"
            maxLength={120}
            required
            value={title}
            disabled={busy}
            onChange={(event) => setTitle(event.currentTarget.value)}
          />
        </div>
        <div className="w-40 space-y-1.5">
          <label htmlFor="holiday-kind" className="text-sm font-medium">
            Tipo
          </label>
          <select
            id="holiday-kind"
            className="min-h-11 w-full rounded-md border bg-background px-3 text-sm"
            value={kind}
            disabled={busy}
            onChange={(event) => setKind(event.currentTarget.value as HolidayRecord["kind"])}
          >
            <option value="holiday">Feriado</option>
            <option value="non_working">No laborable</option>
          </select>
        </div>
        <Button type="submit" className="min-h-11" disabled={busy}>
          Agregar feriado
        </Button>
      </form>
    </section>
  );
}
