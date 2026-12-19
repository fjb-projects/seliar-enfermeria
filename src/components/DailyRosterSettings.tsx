import { useState, type FormEvent } from "react";
import type { DailyRosterApi, RunWrite } from "@/components/DailyRosterWorkspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tripMinutes } from "@/lib/compensatory-daily-ledger";
import { formatDay, formatHours } from "@/lib/daily-roster-draft";
import type { DestinationRecord, HolidayRecord, RosterMonthView } from "@/lib/daily-roster.server";

const emptyDestination = { id: null, version: null, name: "", distance: "" };
type DestinationDraft = {
  id: string | null;
  version: number | null;
  name: string;
  distance: string;
};

export function DailyRosterSettings(props: {
  view: RosterMonthView;
  api: DailyRosterApi;
  busy: boolean;
  run: RunWrite;
}) {
  return (
    <div className="grid gap-8 xl:grid-cols-2">
      <Destinations {...props} />
      <Holidays {...props} />
    </div>
  );
}

type SectionProps = Parameters<typeof DailyRosterSettings>[0];

function Destinations({ view, api, busy, run }: SectionProps) {
  const [draft, setDraft] = useState<DestinationDraft>(emptyDestination);
  const distanceKm = /^\d{1,4}$/.test(draft.distance.trim()) ? Number(draft.distance) : 0;

  async function save(event: FormEvent) {
    event.preventDefault();
    const data = {
      id: draft.id,
      expectedVersion: draft.version,
      name: draft.name.trim(),
      distanceKm,
    };
    const ok = await run(
      "destination",
      data,
      (clientOperationId) => api.saveDestination({ data: { ...data, clientOperationId } }),
      `Destino ${data.name} guardado.`,
    );
    if (ok) setDraft(emptyDestination);
  }

  return (
    <section aria-labelledby="roster-destinations-heading" className="space-y-3">
      <div>
        <h3 id="roster-destinations-heading" className="text-base font-semibold">
          Destinos de viaje
        </h3>
        <p className="max-w-[70ch] text-sm text-muted-foreground">
          Kilómetros de ida, por ruta. Hasta 100 km suma 6 h; hasta 250 km, 12 h; más de 250 km, 18
          h. Cambiar una distancia recalcula los viajes ya cargados a ese destino.
        </p>
      </div>
      {view.destinations.length > 0 && (
        <ul className="divide-y rounded-lg border bg-card text-sm">
          {view.destinations.map((item: DestinationRecord) => (
            <li key={item.id} className="flex items-center gap-3 px-3 py-1.5">
              <span className="min-w-0 flex-1 font-medium">{item.name}</span>
              <span className="tabular-nums text-muted-foreground">
                {item.distanceKm} km · {formatHours(tripMinutes(item.distanceKm))}
              </span>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                disabled={busy}
                aria-label={`Editar ${item.name}`}
                onClick={() =>
                  setDraft({
                    id: item.id,
                    version: item.version,
                    name: item.name,
                    distance: String(item.distanceKm),
                  })
                }
              >
                Editar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(event) => void save(event)} className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1 space-y-1.5">
          <label htmlFor="destination-name" className="text-sm font-medium">
            Destino
          </label>
          <Input
            id="destination-name"
            className="min-h-11"
            maxLength={80}
            required
            value={draft.name}
            disabled={busy}
            onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })}
          />
        </div>
        <div className="w-32 space-y-1.5">
          <label htmlFor="destination-distance" className="text-sm font-medium">
            Distancia (km)
          </label>
          <Input
            id="destination-distance"
            className="min-h-11 tabular-nums"
            inputMode="numeric"
            required
            pattern="[0-9]{1,4}"
            title="Un número entero de kilómetros"
            value={draft.distance}
            disabled={busy}
            onChange={(event) => setDraft({ ...draft, distance: event.currentTarget.value })}
          />
        </div>
        <Button type="submit" className="min-h-11" disabled={busy}>
          {draft.id ? "Guardar cambios" : "Agregar destino"}
        </Button>
        {draft.id && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={busy}
            onClick={() => setDraft(emptyDestination)}
          >
            Cancelar
          </Button>
        )}
      </form>
    </section>
  );
}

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
