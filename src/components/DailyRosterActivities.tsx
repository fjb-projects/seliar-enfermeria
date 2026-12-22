import { useEffect, useRef, useState, type FormEvent } from "react";
import { Ban, Pencil, Plus } from "lucide-react";
import { CompensatoryAgentInput } from "@/components/CompensatoryAgentInput";
import type { DailyRosterApi, RunWrite } from "@/components/DailyRosterWorkspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseHoursText } from "@/lib/compensatory-period-import";
import {
  activityMinutes,
  canEndNextDay,
  formatDay,
  formatHours,
  formatShift,
  formatTime,
  hoursText,
  staffOptions,
  withPlace,
} from "@/lib/daily-roster-draft";
import type { ActivityRecord, RosterStaff, TripPlace } from "@/lib/daily-roster.server";

const MAX_TRIP_HOURS = 72;
const selectClass = "min-h-11 w-full rounded-md border bg-background px-3 text-sm";

/** Asks the panel to open a new trip for an agent; a new `seq` opens it again. */
export type TripRequest = { staffId: string; seq: number };

type Draft = {
  id: string | null;
  version: number | null;
  kind: ActivityRecord["kind"];
  staffId: string;
  description: string;
  hours: string;
  /** The hours came from a suggested place and follow it while the place changes. */
  suggestedHours: boolean;
  start: string;
  end: string;
  endsNextDay: boolean;
};

const emptyDraft: Draft = {
  id: null,
  version: null,
  kind: "trip",
  staffId: "",
  description: "",
  hours: "",
  suggestedHours: false,
  start: "",
  end: "",
  endsNextDay: false,
};
const toDraft = (activity: ActivityRecord): Draft => ({
  id: activity.id,
  version: activity.version,
  kind: activity.kind,
  staffId: activity.staffId,
  description: activity.description ?? "",
  hours: activity.minutes === null ? "" : hoursText(activity.minutes),
  suggestedHours: false,
  start: activity.startMinute === null ? "" : formatTime(activity.startMinute),
  end: activity.endMinute === null ? "" : formatTime(activity.endMinute),
  endsNextDay: activity.endMinute !== null && activity.endMinute - activity.startMinute! > 1440,
});

export function DailyRosterActivities({
  date,
  activities,
  tripPlaces,
  staff,
  dayStaff,
  request,
  name,
  api,
  busy,
  run,
  onDirty,
}: {
  date: string;
  activities: ActivityRecord[];
  tripPlaces: TripPlace[];
  staff: RosterStaff[];
  /** Agents in the day's roster, offered first. */
  dayStaff: string[];
  request: TripRequest | null;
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
  const tripMinutes = active.reduce(
    (total, activity) => total + (activity.kind === "trip" ? (activity.minutes ?? 0) : 0),
    0,
  );

  const addButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const focusPending = useRef(false);
  // A request made before this date was opened is not for this panel.
  const handled = useRef(request?.seq ?? 0);

  function open(next: Draft) {
    returnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    focusPending.current = true;
    setIssue("");
    setVoiding(null);
    setDraft(next);
  }
  function close() {
    setDraft(null);
    const target = returnFocus.current;
    // The control that opened the form may be gone or hidden by now, as in the other pane.
    requestAnimationFrame(() =>
      (target?.isConnected && target.offsetParent ? target : addButton.current)?.focus(),
    );
  }

  useEffect(() => {
    if (!request || request.seq === handled.current) return;
    handled.current = request.seq;
    open({ ...emptyDraft, staffId: request.staffId });
  }, [request]);

  // The form opens with the cursor in its first empty field, in view.
  useEffect(() => {
    if (!draft || !focusPending.current) return;
    focusPending.current = false;
    const field = document.getElementById(
      draft.staffId ? "activity-description" : "activity-staff",
    );
    field?.focus();
    field?.scrollIntoView({ block: "nearest" });
  }, [draft]);

  const change = (changes: Partial<Draft>) =>
    setDraft((current) => current && { ...current, ...changes });

  const changePlace = (description: string) =>
    setDraft((current) => current && withPlace(current, description, tripPlaces));

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const { kind, staffId } = draft;
    const description = draft.description.trim() || null;
    const minutes = kind === "trip" ? parseHoursText(draft.hours) : null;
    if (!staffId) return setIssue("Elegí el agente.");
    if (!description)
      return setIssue(kind === "trip" ? "Escribí el lugar del viaje." : "Escribí el evento.");
    if (kind === "trip" && (minutes === null || minutes > MAX_TRIP_HOURS * 60))
      return setIssue(
        `Indicá las horas del viaje, de 0 a ${MAX_TRIP_HOURS}. Por ejemplo, 12 o 6,5.`,
      );
    if (!schedule) return setIssue("Indicá también la hora de salida.");
    setIssue("");
    const data = {
      id: draft.id,
      expectedVersion: draft.version,
      staffId,
      date,
      kind,
      description,
      minutes,
      ...schedule,
    };
    const ok = await run(
      "activity",
      data,
      (clientOperationId) => api.saveActivity({ data: { ...data, clientOperationId } }),
      kind === "trip" ? "Viaje guardado." : "Evento guardado.",
    );
    if (ok) close();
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
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div>
          <h3 id="roster-activities-heading" className="text-base font-semibold">
            Viajes y eventos<span className="sr-only"> del {formatDay(date)}</span>
          </h3>
          <p className="text-sm text-muted-foreground tabular-nums">
            {active.length === 0
              ? "Ninguno cargado."
              : `${active.length} cargado${active.length === 1 ? "" : "s"}${tripMinutes ? ` · viajes ${formatHours(tripMinutes)}` : ""}`}
          </p>
        </div>
        <Button
          ref={addButton}
          type="button"
          variant="outline"
          className="min-h-11 gap-2"
          aria-label="Agregar viaje o evento"
          disabled={busy || draft !== null}
          onClick={() => open(emptyDraft)}
        >
          <Plus aria-hidden="true" className="size-4" /> Agregar
        </Button>
      </div>

      {active.length > 0 && (
        <ul className="divide-y rounded-lg border bg-card text-sm">
          {active.map((activity) => {
            const label = activity.description;
            return (
              <li key={activity.id} className="flex items-start gap-1 py-1.5 pl-3 pr-1">
                <div className="min-w-0 flex-1 py-1">
                  <p className="font-medium">{name(activity.staffId)}</p>
                  <p className="text-muted-foreground">
                    {activity.kind === "trip" ? "Viaje a" : "Evento:"} {label}
                    {activity.kind === "trip" &&
                      (activity.minutes === null
                        ? ". Faltan las horas"
                        : ` (${formatHours(activity.minutes)})`)}
                    {activity.startMinute !== null &&
                      (activity.endMinute === null
                        ? `, salida ${formatTime(activity.startMinute)}${activity.startMinute >= 1440 ? " del día siguiente" : ""}`
                        : `, de ${formatShift(activity.startMinute, activity.endMinute)}`)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0"
                  disabled={busy}
                  title="Editar"
                  aria-label={`Editar ${label} de ${name(activity.staffId)}`}
                  onClick={() => open(toDraft(activity))}
                >
                  <Pencil aria-hidden="true" className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0"
                  disabled={busy}
                  title="Anular"
                  aria-label={`Anular ${label} de ${name(activity.staffId)}`}
                  onClick={() => {
                    setIssue("");
                    setDraft(null);
                    setVoiding({ activity, reason: "" });
                  }}
                >
                  <Ban aria-hidden="true" className="size-4" />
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
          aria-label={draft.id ? "Editar viaje o evento" : "Nuevo viaje o evento"}
          className="space-y-3 rounded-lg border bg-card p-3"
        >
          <div className="grid grid-cols-2 gap-3 @4xl/activities:grid-cols-4">
            <div className="col-span-2 @4xl/activities:col-span-1">
              <CompensatoryAgentInput
                key={draft.id ?? `new:${draft.staffId}`}
                id="activity-staff"
                label="Agente"
                value={draft.staffId}
                options={staffOptions(staff, [draft.staffId], dayStaff)}
                disabled={busy}
                onSelect={(staffId) => change({ staffId: staffId ?? "" })}
              />
            </div>
            <div className="col-span-2 space-y-1.5 @4xl/activities:col-span-1">
              <label htmlFor="activity-description" className="text-sm font-medium">
                {draft.kind === "event" ? "Evento" : "Lugar"}
              </label>
              <Input
                id="activity-description"
                className="min-h-11"
                maxLength={120}
                autoComplete="off"
                list={draft.kind === "trip" && tripPlaces.length ? "activity-places" : undefined}
                value={draft.description}
                disabled={busy}
                onChange={(event) => changePlace(event.currentTarget.value)}
              />
              {draft.kind === "trip" && tripPlaces.length > 0 && (
                <datalist id="activity-places">
                  {tripPlaces.map((place) => (
                    <option key={place.name} value={place.name}>
                      {formatHours(place.minutes)}
                    </option>
                  ))}
                </datalist>
              )}
            </div>
            {draft.kind === "trip" && (
              <div className="space-y-1.5">
                <label htmlFor="activity-hours" className="text-sm font-medium">
                  Horas
                </label>
                <Input
                  id="activity-hours"
                  inputMode="decimal"
                  className="min-h-11 tabular-nums"
                  maxLength={6}
                  value={draft.hours}
                  disabled={busy}
                  aria-describedby="activity-hours-help"
                  onChange={(event) =>
                    change({ hours: event.currentTarget.value, suggestedHours: false })
                  }
                />
                <p id="activity-hours-help" className="text-xs text-muted-foreground">
                  {draft.suggestedHours
                    ? "Las del último viaje a este lugar."
                    : "Por ejemplo, 12 o 6,5."}
                </p>
              </div>
            )}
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
                  change({
                    kind: event.currentTarget.value as Draft["kind"],
                    hours: "",
                    suggestedHours: false,
                  })
                }
              >
                <option value="trip">Viaje</option>
                <option value="event">Evento</option>
              </select>
            </div>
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
            No cargues datos de pacientes. Suma cuando el parte del día está confirmado.{" "}
            {draft.kind === "trip"
              ? "El viaje suma las horas que cargás. El horario es opcional y queda como referencia."
              : "Cargá el horario si coincide con una guardia del agente: solo suma la parte que queda afuera."}{" "}
            Una salida antes de las 06:00 es de la madrugada siguiente al {formatDay(date)}.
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
              onClick={close}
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
