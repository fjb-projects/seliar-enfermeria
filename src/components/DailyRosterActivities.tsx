import { useEffect, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { CompensatoryAgentInput } from "@/components/CompensatoryAgentInput";
import type { DailyRosterApi, RunWrite } from "@/components/DailyRosterWorkspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tripMinutes } from "@/lib/compensatory-daily-ledger";
import {
  activityMinutes,
  canEndNextDay,
  formatDay,
  formatHours,
  formatShift,
  formatTime,
  staffOptions,
} from "@/lib/daily-roster-draft";
import type { ActivityRecord, DestinationRecord, RosterStaff } from "@/lib/daily-roster.server";

const OTHER = "other";
const selectClass = "min-h-11 w-full rounded-md border bg-background px-3 text-sm";

type Draft = {
  id: string | null;
  version: number | null;
  kind: ActivityRecord["kind"];
  staffId: string;
  destinationId: string;
  description: string;
  start: string;
  end: string;
  endsNextDay: boolean;
};

const emptyDraft: Draft = {
  id: null,
  version: null,
  kind: "trip",
  staffId: "",
  destinationId: "",
  description: "",
  start: "",
  end: "",
  endsNextDay: false,
};
const toDraft = (activity: ActivityRecord): Draft => ({
  id: activity.id,
  version: activity.version,
  kind: activity.kind,
  staffId: activity.staffId,
  destinationId: activity.destinationId ?? (activity.kind === "trip" ? OTHER : ""),
  description: activity.description ?? "",
  start: activity.startMinute === null ? "" : formatTime(activity.startMinute),
  end: activity.endMinute === null ? "" : formatTime(activity.endMinute),
  endsNextDay: activity.endMinute !== null && activity.endMinute - activity.startMinute! > 1440,
});

export function DailyRosterActivities({
  date,
  activities,
  destinations,
  staff,
  name,
  api,
  busy,
  run,
  onDirty,
}: {
  date: string;
  activities: ActivityRecord[];
  destinations: DestinationRecord[];
  staff: RosterStaff[];
  name: (staffId: string) => string;
  api: DailyRosterApi;
  busy: boolean;
  run: RunWrite;
  onDirty: (dirty: boolean) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [voiding, setVoiding] = useState<{ activity: ActivityRecord; reason: string } | null>(null);
  const [issue, setIssue] = useState("");
  const schedule = draft && activityMinutes(draft);
  const pending = draft !== null || voiding !== null;
  useEffect(() => onDirty(pending), [onDirty, pending]);

  const active = activities.filter((activity) => activity.status === "active");
  const destinationOf = (activity: ActivityRecord) =>
    destinations.find((item) => item.id === activity.destinationId);

  const change = (changes: Partial<Draft>) =>
    setDraft((current) => current && { ...current, ...changes });

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const { kind, staffId } = draft;
    const listed = kind === "trip" && draft.destinationId && draft.destinationId !== OTHER;
    const description = listed ? null : draft.description.trim() || null;
    if (!staffId) return setIssue("Elegí el agente.");
    if (kind === "trip" && !draft.destinationId) return setIssue("Elegí el destino.");
    if (!listed && !description)
      return setIssue(kind === "trip" ? "Escribí el destino." : "Escribí el evento.");
    if (!schedule) return setIssue("Indicá también la hora de salida.");
    setIssue("");
    const data = {
      id: draft.id,
      expectedVersion: draft.version,
      staffId,
      date,
      kind,
      destinationId: listed ? draft.destinationId : null,
      description,
      ...schedule,
    };
    const ok = await run(
      "activity",
      data,
      (clientOperationId) => api.saveActivity({ data: { ...data, clientOperationId } }),
      kind === "trip" ? "Viaje guardado." : "Evento guardado.",
    );
    if (ok) setDraft(null);
  }

  async function confirmVoid(event: FormEvent) {
    event.preventDefault();
    if (!voiding) return;
    const reason = voiding.reason.trim();
    if (!reason) return setIssue("Indicá el motivo de la anulación.");
    setIssue("");
    const data = { id: voiding.activity.id, expectedVersion: voiding.activity.version, reason };
    const ok = await run(
      "void-activity",
      data,
      (clientOperationId) => api.voidActivity({ data: { ...data, clientOperationId } }),
      "Anulado. Ya no suma.",
    );
    if (ok) setVoiding(null);
  }

  return (
    <section aria-labelledby="roster-activities-heading" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 id="roster-activities-heading" className="text-base font-semibold">
            Viajes y eventos del {formatDay(date)}
          </h3>
          <p className="text-sm text-muted-foreground">
            No cargues datos de pacientes. Suman cuando el parte del día está confirmado.
          </p>
        </div>
        {!draft && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-2"
            disabled={busy}
            onClick={() => {
              setIssue("");
              setVoiding(null);
              setDraft(emptyDraft);
            }}
          >
            <Plus aria-hidden="true" className="size-4" /> Agregar viaje o evento
          </Button>
        )}
      </div>

      {active.length === 0 && !draft && (
        <p className="text-sm text-muted-foreground">No hay viajes ni eventos cargados.</p>
      )}
      {active.length > 0 && (
        <ul className="divide-y rounded-lg border bg-card text-sm">
          {active.map((activity) => {
            const destination = destinationOf(activity);
            const label = destination?.name ?? activity.description;
            return (
              <li key={activity.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{name(activity.staffId)}</p>
                  <p className="text-muted-foreground">
                    {activity.kind === "trip" ? "Viaje a" : "Evento:"} {label}
                    {destination && ` (${formatHours(tripMinutes(destination.distanceKm))})`}
                    {activity.kind === "trip" && !destination && ". Falta agregarlo a la lista"}
                    {activity.startMinute !== null &&
                      (activity.endMinute === null
                        ? `, salida ${formatTime(activity.startMinute)}${activity.startMinute >= 1440 ? " del día siguiente" : ""}`
                        : `, de ${formatShift(activity.startMinute, activity.endMinute)}`)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  disabled={busy}
                  aria-label={`Editar ${label} de ${name(activity.staffId)}`}
                  onClick={() => {
                    setIssue("");
                    setVoiding(null);
                    setDraft(toDraft(activity));
                  }}
                >
                  Editar
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  disabled={busy}
                  aria-label={`Anular ${label} de ${name(activity.staffId)}`}
                  onClick={() => {
                    setIssue("");
                    setDraft(null);
                    setVoiding({ activity, reason: "" });
                  }}
                >
                  Anular
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      {voiding && (
        <form onSubmit={(event) => void confirmVoid(event)} className="max-w-xl space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="activity-void-reason" className="text-sm font-medium">
              Motivo para anular el {voiding.activity.kind === "trip" ? "viaje" : "evento"} de{" "}
              {name(voiding.activity.staffId)}
            </label>
            <Input
              id="activity-void-reason"
              className="min-h-11"
              maxLength={500}
              value={voiding.reason}
              disabled={busy}
              onChange={(event) => setVoiding({ ...voiding, reason: event.currentTarget.value })}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" className="min-h-11" disabled={busy}>
              {busy ? "Anulando…" : "Anular"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={busy}
              onClick={() => setVoiding(null)}
            >
              Volver
            </Button>
          </div>
        </form>
      )}

      {draft && (
        <form
          onSubmit={(event) => void save(event)}
          className="space-y-4 rounded-lg border bg-card p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5">
              <label htmlFor="activity-kind" className="text-sm font-medium">
                Tipo
              </label>
              <select
                id="activity-kind"
                className={selectClass}
                value={draft.kind}
                disabled={busy}
                onChange={(event) =>
                  change({ kind: event.currentTarget.value as Draft["kind"], description: "" })
                }
              >
                <option value="trip">Viaje</option>
                <option value="event">Evento</option>
              </select>
            </div>
            <CompensatoryAgentInput
              key={draft.id ?? "new"}
              id="activity-staff"
              label="Agente"
              value={draft.staffId}
              options={staffOptions(staff, [draft.staffId])}
              disabled={busy}
              onSelect={(staffId) => change({ staffId: staffId ?? "" })}
            />
            {draft.kind === "trip" && (
              <div className="space-y-1.5">
                <label htmlFor="activity-destination" className="text-sm font-medium">
                  Destino
                </label>
                <select
                  id="activity-destination"
                  className={selectClass}
                  value={draft.destinationId}
                  disabled={busy}
                  onChange={(event) => change({ destinationId: event.currentTarget.value })}
                >
                  <option value="">Elegí el destino…</option>
                  {destinations.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {formatHours(tripMinutes(item.distanceKm))}
                    </option>
                  ))}
                  <option value={OTHER}>Otro, no está en la lista</option>
                </select>
              </div>
            )}
            {(draft.kind === "event" || draft.destinationId === OTHER) && (
              <div className="space-y-1.5">
                <label htmlFor="activity-description" className="text-sm font-medium">
                  {draft.kind === "event" ? "Evento" : "Nombre del destino"}
                </label>
                <Input
                  id="activity-description"
                  className="min-h-11"
                  maxLength={120}
                  value={draft.description}
                  disabled={busy}
                  onChange={(event) => change({ description: event.currentTarget.value })}
                />
              </div>
            )}
            {(["start", "end"] as const).map((field) => (
              <div key={field} className="space-y-1.5">
                <label htmlFor={`activity-${field}`} className="text-sm font-medium">
                  {field === "start" ? "Salida (opcional)" : "Regreso (opcional)"}
                </label>
                <Input
                  id={`activity-${field}`}
                  type="time"
                  className="min-h-11 tabular-nums"
                  value={draft[field]}
                  disabled={busy}
                  onChange={(event) => change({ [field]: event.currentTarget.value })}
                />
              </div>
            ))}
          </div>
          <p className="max-w-[70ch] text-xs text-muted-foreground">
            Cargá el horario si coincide con una guardia del agente: solo suma la parte que queda
            afuera. Una salida antes de las 06:00 es de la madrugada siguiente al {formatDay(date)}.
          </p>
          {schedule && schedule.startMinute !== null && (
            <div className="flex flex-wrap items-center gap-x-4 text-sm">
              <p>
                {schedule.endMinute === null
                  ? `Salida ${formatTime(schedule.startMinute)}${schedule.startMinute >= 1440 ? " del día siguiente" : ""}, sin regreso.`
                  : `${formatHours(schedule.endMinute - schedule.startMinute)}, de ${formatShift(schedule.startMinute, schedule.endMinute)}.`}
              </p>
              {draft.end && canEndNextDay(draft) && (
                <label className="inline-flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={draft.endsNextDay}
                    disabled={busy}
                    onChange={(event) => change({ endsNextDay: event.currentTarget.checked })}
                  />
                  Regresa al día siguiente
                </label>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="min-h-11" disabled={busy}>
              {busy ? "Guardando…" : draft.kind === "trip" ? "Guardar viaje" : "Guardar evento"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={busy}
              onClick={() => setDraft(null)}
            >
              Cancelar
            </Button>
          </div>
        </form>
      )}
      {issue && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {issue}
        </p>
      )}
    </section>
  );
}
