import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ChevronDown, Clock, Copy, Plane, Plus, StickyNote, Trash2 } from "lucide-react";
import { CompensatoryAgentInput } from "@/components/CompensatoryAgentInput";
import { DailyRosterImport } from "@/components/DailyRosterImport";
import type { DailyRosterApi, RunWrite } from "@/components/DailyRosterWorkspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  byUnit,
  daySummary,
  describeRosterEnd,
  draftFromEntry,
  entriesFromDrafts,
  entryKindLabels,
  formatDay,
  formatHours,
  formatShift,
  isAbsence,
  rosterEndsAt,
  shiftMinutes,
  staffOptions,
  type RosterDraft,
} from "@/lib/daily-roster-draft";
import { FLOATING_UNIT } from "@/lib/daily-roster-import";
import type { RosterDayView, RosterEntry, RosterStaff } from "@/lib/daily-roster.server";
import { addOperationalDays } from "@/lib/efa-staffing-plan.date";
import { cn } from "@/lib/utils";

type Mode = "plan" | "confirm" | "view" | "correct";

let nextKey = 0;
const newKey = () => `row-${++nextKey}`;
const toDrafts = (entries: RosterEntry[]) =>
  byUnit(entries).map((item) => draftFromEntry(item, newKey()));

/** The usual times, so most rows are picked from a list; any other one is typed. */
const timePresets = {
  start: ["06:00", "07:00", "08:00", "14:00"],
  end: ["06:00", "07:00", "08:00", "14:00", "22:00"],
};
const OTHER_TIME = "other";
const headings: Record<Mode, string> = {
  plan: "Planificación",
  confirm: "Confirmar lo trabajado",
  view: "Trabajado",
  correct: "Corregir lo trabajado",
};

export function DailyRosterDay({
  day,
  today,
  staff,
  units,
  name,
  api,
  busy,
  run,
  feedback,
  onDirty,
  onTrip,
}: {
  day: RosterDayView;
  today: string;
  staff: RosterStaff[];
  /** Units of the EFA catalog, the list every row chooses from. */
  units: string[];
  name: (staffId: string) => string;
  api: DailyRosterApi;
  busy: boolean;
  run: RunWrite;
  /** Result of the last save, shown next to the button that saves. */
  feedback: ReactNode;
  onDirty: (dirty: boolean) => void;
  /** Opens the trip form for an agent of the day. */
  onTrip: (staffId: string) => void;
}) {
  const { date, roster } = day;
  // The server refuses a confirmation while a guard is running, so the screen does not offer it.
  const planned = roster?.planned ?? [];
  const planPending = useIsBefore(rosterEndsAt(date, planned));
  const [mode, setMode] = useState<Mode>(
    !roster
      ? "plan"
      : roster.status === "confirmed"
        ? "view"
        : date < today && !planPending
          ? "confirm"
          : "plan",
  );
  const [rows, setRows] = useState<RosterDraft[]>(() =>
    toDrafts(roster ? (roster.status === "confirmed" ? roster.worked : roster.planned) : []),
  );
  const [reason, setReason] = useState("");
  const [issue, setIssue] = useState("");
  const [copying, setCopying] = useState(false);
  const [edited, setEdited] = useState(false);
  const sourceDate = addOperationalDays(date, -4);
  const locked = busy || copying;
  // A row that is being made longer counts too, as it does when the server saves it.
  const typed = rows.map((row) => ({
    endMinute: isAbsence(row.kind) ? null : (shiftMinutes(row)?.[1] ?? null),
  }));
  const shownEnd = [...planned, ...typed];
  const savePending = useIsBefore(rosterEndsAt(date, shownEnd)) && mode !== "plan";
  const waiting = planPending && roster?.status === "planned" && date <= today;

  const markEdited = (value: boolean) => {
    setEdited(value);
    onDirty(value);
  };
  // Mounted again after every save and every change of date: nothing is pending at that point.
  useEffect(() => onDirty(false), [onDirty]);

  function change(next: RosterDraft[]) {
    setRows(next);
    setIssue("");
    markEdited(true);
  }

  function addRow() {
    // Units usually share the schedule, so the new row starts from the last one.
    const last = [...rows].reverse().find((row) => !isAbsence(row.kind));
    change([
      ...rows,
      {
        key: newKey(),
        staffId: "",
        kind: "guard",
        unit: "",
        start: last?.start ?? "",
        end: last?.end ?? "",
        endsNextDay: false,
        note: "",
      },
    ]);
  }

  async function copyCycle() {
    if (rows.length && !window.confirm("Se van a reemplazar las filas cargadas. ¿Continuar?"))
      return;
    setCopying(true);
    try {
      const source = await api.getDay({ data: { date: sourceDate } });
      if (source.roster) change(toDrafts(source.roster.planned));
      else setIssue(`El ${formatDay(sourceDate)} no tiene planificación para copiar.`);
    } catch {
      setIssue(`No se pudo leer el ${formatDay(sourceDate)}. Intentá de nuevo.`);
    }
    setCopying(false);
  }

  function startMode(next: Mode, entries: RosterEntry[]) {
    if (edited && !window.confirm("Hay cambios sin guardar. ¿Querés descartarlos?")) return;
    setMode(next);
    setRows(toDrafts(entries));
    setReason("");
    setIssue("");
    markEdited(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const result = entriesFromDrafts(rows);
    if (!result.ok) return setIssue(result.error);
    if (mode === "correct" && !reason.trim()) return setIssue("Indicá el motivo de la corrección.");
    setIssue("");
    const { entries } = result;
    if (mode === "plan") {
      const data = { date, expectedVersion: roster?.version ?? null, entries };
      await run(
        "plan",
        data,
        (clientOperationId) => api.savePlan({ data: { ...data, clientOperationId } }),
        `Planificación del ${formatDay(date)} guardada.`,
      );
      return;
    }
    const data = {
      date,
      expectedVersion: roster!.version,
      entries,
      reason: mode === "correct" ? reason.trim() : null,
    };
    await run(
      "confirm",
      data,
      (clientOperationId) => api.confirmDay({ data: { ...data, clientOperationId } }),
      `Parte del ${formatDay(date)} ${mode === "correct" ? "corregido" : "confirmado"}.`,
    );
  }

  const status = !roster
    ? "Sin planificación cargada."
    : roster.status === "confirmed"
      ? "Confirmado. Suma al acumulado."
      : mode === "confirm"
        ? "Revisá reemplazos, ausencias y horarios antes de confirmar."
        : waiting
          ? "Previsto. Se confirma cuando termine la última guardia."
          : "Previsto. Todavía no suma al acumulado.";
  const summary =
    mode === "view" && roster
      ? daySummary(roster.worked.map(entryHours))
      : rows.length
        ? daySummary(
            rows.map((row) => {
              const shift = isAbsence(row.kind) ? null : shiftMinutes(row);
              return { kind: row.kind, minutes: shift && shift[1] - shift[0] };
            }),
          )
        : null;
  const title = (
    <div className="min-w-0">
      <h3 id="roster-day-heading" className="text-base font-semibold">
        {headings[mode]} {mode === "view" ? "el" : "del"} {formatDay(date)}
      </h3>
      <p className="text-sm text-muted-foreground">
        {status}
        {summary && (
          <>
            {" "}
            <span className="font-medium text-foreground tabular-nums">{summary}</span>
          </>
        )}
      </p>
    </div>
  );

  if (mode === "view" && roster)
    return (
      <section aria-labelledby="roster-day-heading" className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          {title}
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={busy}
            onClick={() => startMode("correct", roster.worked)}
          >
            Corregir
          </Button>
        </div>
        <div className="flex flex-wrap gap-x-3">{feedback}</div>
        <EntryTable entries={roster.worked} name={name} busy={busy} onTrip={onTrip} />
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-medium">Ver lo previsto</summary>
          <EntryTable entries={roster.planned} name={name} busy={busy} />
        </details>
      </section>
    );

  return (
    <section aria-labelledby="roster-day-heading" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {title}
        <div className="flex flex-wrap gap-2 @max-[36rem]/roster:grid @max-[36rem]/roster:w-full @max-[36rem]/roster:grid-cols-2 @max-[36rem]/roster:[&_button]:h-auto @max-[36rem]/roster:[&_button]:whitespace-normal @max-[36rem]/roster:[&_button]:px-2 @max-[36rem]/roster:[&_button]:leading-tight">
          {mode === "plan" && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 gap-2"
              disabled={locked}
              title="Trae la planificación del mismo turno, 4 días antes."
              onClick={() => void copyCycle()}
            >
              <Copy aria-hidden="true" className="size-4" />
              {copying ? "Copiando…" : `Copiar del ${formatDay(sourceDate)}`}
            </Button>
          )}
          {(mode === "plan" || mode === "confirm") && (
            <DailyRosterImport
              date={date}
              staff={staff}
              units={units}
              replacing={rows.length}
              disabled={locked}
              newKey={newKey}
              onApply={change}
            />
          )}
          {waiting && mode === "plan" && (
            <AvailableFrom id="roster-confirm-from" from={describeRosterEnd(date, planned)} />
          )}
          {roster?.status === "planned" && date <= today && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={locked || (mode === "plan" && planPending)}
              aria-describedby={waiting && mode === "plan" ? "roster-confirm-from" : undefined}
              onClick={() => startMode(mode === "plan" ? "confirm" : "plan", roster.planned)}
            >
              {mode === "plan" ? "Confirmar lo trabajado" : "Editar la planificación"}
            </Button>
          )}
          {mode === "correct" && roster && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={locked}
              onClick={() => startMode("view", roster.worked)}
            >
              Cancelar corrección
            </Button>
          )}
        </div>
      </div>

      <form onSubmit={(event) => void save(event)} className="space-y-3">
        {rows.length === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-6 text-sm text-muted-foreground">
            Agregá a cada agente con su móvil y horario, o copiá la planificación de 4 días antes y
            corregí los cambios.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {rows.map((row, index) => (
              <EntryRow
                key={row.key}
                row={row}
                index={index}
                // A refused save names its row: that one has to be in sight.
                failed={issue.startsWith(`Fila ${index + 1}:`)}
                options={staffOptions(staff, [row.staffId])}
                units={units}
                approvedOff={
                  !isAbsence(row.kind) &&
                  day.approvedCompensatories.some((item) => item.staffId === row.staffId)
                }
                disabled={locked}
                onChange={(changes) =>
                  change(
                    rows.map((item) => (item.key === row.key ? { ...item, ...changes } : item)),
                  )
                }
                onRemove={() => change(rows.filter((item) => item.key !== row.key))}
              />
            ))}
          </ul>
        )}

        {mode === "correct" && (
          <div className="max-w-xl space-y-1.5">
            <label htmlFor="roster-reason" className="text-sm font-medium">
              Motivo de la corrección
            </label>
            <Input
              id="roster-reason"
              className="min-h-11"
              maxLength={500}
              value={reason}
              disabled={locked}
              onChange={(event) => {
                setReason(event.currentTarget.value);
                markEdited(true);
              }}
            />
          </div>
        )}
        {/* Stays at the bottom of the screen while the list scrolls, with the result of saving. */}
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t bg-background/95 py-2 backdrop-blur-sm max-md:bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] max-md:justify-between sm:gap-3 md:py-3">
          <Button
            type="button"
            variant="outline"
            className="flex min-h-11 gap-2 max-sm:px-2"
            disabled={locked}
            onClick={addRow}
          >
            <Plus aria-hidden="true" className="size-4" /> Agregar agente
          </Button>
          <div className="flex min-w-0 flex-1 flex-wrap gap-x-3 max-sm:order-first max-sm:basis-full max-sm:empty:hidden">
            {issue ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {issue}
              </p>
            ) : savePending ? (
              <AvailableFrom id="roster-save-from" from={describeRosterEnd(date, shownEnd)} />
            ) : (
              feedback
            )}
          </div>
          <Button
            type="submit"
            className="min-h-11 max-sm:px-2"
            disabled={locked || rows.length === 0 || savePending}
            aria-describedby={savePending ? "roster-save-from" : undefined}
          >
            {busy
              ? "Guardando…"
              : mode === "plan"
                ? "Guardar planificación"
                : mode === "confirm"
                  ? "Confirmar parte"
                  : "Guardar corrección"}
          </Button>
        </div>
      </form>
    </section>
  );
}

/** True while that moment has not arrived; renders again when it does. */
function useIsBefore(moment: number) {
  const [, setArrived] = useState(0);
  const wait = moment - Date.now();
  useEffect(() => {
    const left = moment - Date.now();
    // Longer waits overflow the timer, and no one keeps a screen open for that long.
    if (left <= 0 || left > 2 ** 31 - 1) return;
    const timer = setTimeout(() => setArrived(moment), left);
    return () => clearTimeout(timer);
  }, [moment]);
  return wait > 0;
}

function AvailableFrom({ id, from }: { id: string; from: string }) {
  return (
    <Badge id={id} variant="secondary" className="gap-1.5 self-center py-1 tabular-nums">
      <Clock aria-hidden="true" className="size-3.5" />
      Se habilita el {from}
    </Badge>
  );
}

const entryHours = (entry: RosterEntry) => ({
  kind: entry.kind,
  minutes:
    entry.startMinute !== null && entry.endMinute !== null
      ? entry.endMinute - entry.startMinute
      : null,
});

function EntryRow({
  row,
  index,
  options,
  units,
  approvedOff,
  failed,
  disabled,
  onChange,
  onRemove,
}: {
  row: RosterDraft;
  index: number;
  options: { id: string; label: string }[];
  units: string[];
  approvedOff: boolean;
  failed: boolean;
  disabled: boolean;
  onChange: (changes: Partial<RosterDraft>) => void;
  onRemove: () => void;
}) {
  const id = (field: string) => `${row.key}-${field}`;
  const absent = isAbsence(row.kind);
  const shift = absent ? null : shiftMinutes(row);
  const [noteOpen, setNoteOpen] = useState(row.note !== "");
  const [typing, setTyping] = useState<"start" | "end" | null>(null);
  // 07:00 to 08:00 can be one hour or a whole guard plus one: only then the day has to be said.
  const ambiguous =
    shift !== null && (shift[1] - shift[0] <= 6 * 60 || row.endsNextDay) && shift[0] < 1440;
  const columnLabel = "text-sm font-medium";
  // On narrow screens a complete row is folded into one summary, and opens to be changed.
  const complete = row.staffId !== "" && (absent || (row.unit !== "" && shift !== null));
  const [open, setOpen] = useState(!complete);
  const expanded = open || failed || !complete;
  const detail = absent
    ? entryKindLabels[row.kind]
    : [row.unit, shift && `${row.start}–${row.end}`, shift && formatHours(shift[1] - shift[0])]
        .filter(Boolean)
        .join(" · ");
  return (
    <li
      className={cn(
        "grid grid-cols-2 gap-x-2 gap-y-2 p-2 @min-[51rem]/roster:grid-cols-[minmax(8.5rem,1fr)_9rem_7rem_6rem_6rem_5rem_auto] @min-[51rem]/roster:items-end",
        // On wide rows the first row's labels head the columns.
        index > 0 &&
          "@min-[51rem]/roster:[&_label]:sr-only @min-[51rem]/roster:[&_[data-column]]:sr-only",
      )}
    >
      <button
        type="button"
        className="col-span-full flex min-h-11 items-center gap-2 text-left @min-[51rem]/roster:hidden"
        aria-expanded={expanded}
        aria-controls={id("fields")}
        disabled={!complete || failed}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {index + 1}.{" "}
            {options.find((option) => option.id === row.staffId)?.label ?? "Sin agente"}
          </span>
          <span className="block text-xs text-muted-foreground tabular-nums">
            {detail}
            {row.note && " · con nota"}
          </span>
        </span>
        {complete && (
          <ChevronDown
            aria-hidden="true"
            className={cn("size-4 shrink-0", expanded && "rotate-180")}
          />
        )}
      </button>
      <div id={id("fields")} className={cn("contents", !expanded && "@max-[51rem]/roster:hidden")}>
        <div className="col-span-2 @min-[51rem]/roster:col-span-1">
          <CompensatoryAgentInput
            id={id("staff")}
            label="Agente"
            value={row.staffId}
            options={options}
            disabled={disabled}
            onSelect={(staffId) => onChange({ staffId: staffId ?? "" })}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={id("kind")} className={columnLabel}>
            Tipo
          </label>
          <select
            id={id("kind")}
            className="min-h-11 w-full rounded-md border bg-background px-2 text-sm"
            value={row.kind}
            disabled={disabled}
            onChange={(event) => {
              const kind = event.currentTarget.value as RosterDraft["kind"];
              onChange({
                kind,
                ...(kind === "floating" && !row.unit ? { unit: FLOATING_UNIT } : {}),
              });
            }}
          >
            {Object.entries(entryKindLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={id("unit")} className={columnLabel}>
            Móvil
          </label>
          <select
            id={id("unit")}
            className="min-h-11 w-full rounded-md border bg-background px-2 text-sm"
            value={row.unit}
            disabled={disabled}
            onChange={(event) => onChange({ unit: event.currentTarget.value })}
          >
            <option value="">—</option>
            {/* A unit loaded before, or one taken out of the catalog since, stays selectable. */}
            {[...new Set([...units, FLOATING_UNIT, ...(row.unit ? [row.unit] : [])])].map(
              (unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ),
            )}
          </select>
        </div>
        {(["start", "end"] as const).map((field) => {
          const value = absent ? "" : row[field];
          const times = [...new Set([...timePresets[field], ...(value ? [value] : [])])].sort();
          return (
            <div key={field} className="space-y-1.5">
              <label htmlFor={id(field)} className={columnLabel}>
                {field === "start" ? "Entrada" : "Salida"}
              </label>
              <select
                id={id(field)}
                className="min-h-11 w-full rounded-md border bg-background px-2 text-sm tabular-nums"
                value={value}
                disabled={disabled || absent}
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  if (next === OTHER_TIME) return setTyping(field);
                  setTyping(null);
                  onChange({ [field]: next });
                }}
              >
                <option value="">—</option>
                {times.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
                <option value={OTHER_TIME}>Otro horario…</option>
              </select>
            </div>
          );
        })}
        <div className="space-y-1.5">
          <span data-column="" className={columnLabel}>
            Horas
          </span>
          <p className="flex min-h-11 items-center text-sm tabular-nums">
            {shift ? (
              <>
                <span aria-hidden="true">{formatHours(shift[1] - shift[0])}</span>
                <span className="sr-only">
                  {formatHours(shift[1] - shift[0])}, de {formatShift(...shift)}.
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">{absent ? "No suma horas." : "—"}</span>
            )}
          </p>
        </div>
        <div className="flex justify-end gap-1 self-end">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn("size-11", row.note && "text-primary")}
            aria-label={`Nota de la fila ${index + 1}`}
            aria-expanded={noteOpen}
            aria-controls={id("note")}
            title={row.note || "Agregar una nota"}
            disabled={disabled}
            onClick={() => setNoteOpen((open) => !open)}
          >
            <StickyNote aria-hidden="true" className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={`Quitar fila ${index + 1}`}
            disabled={disabled}
            onClick={onRemove}
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </Button>
        </div>
        {typing && !absent && (
          <div className="col-span-full flex flex-wrap items-center gap-2">
            <label htmlFor={id("typed-time")} className="!not-sr-only shrink-0 text-sm font-medium">
              {typing === "start" ? "Otro horario de entrada" : "Otro horario de salida"}
            </label>
            <Input
              id={id("typed-time")}
              type="time"
              autoFocus
              className="min-h-11 w-32 px-2 tabular-nums"
              value={row[typing]}
              disabled={disabled}
              onChange={(event) => onChange({ [typing]: event.currentTarget.value })}
            />
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              disabled={disabled}
              onClick={() => {
                setTyping(null);
                document.getElementById(id(typing))?.focus();
              }}
            >
              Listo
            </Button>
          </div>
        )}
        {noteOpen && (
          <div className="col-span-full flex items-center gap-2">
            <label htmlFor={id("note")} className="!not-sr-only shrink-0 text-sm font-medium">
              Nota
            </label>
            <Input
              id={id("note")}
              className="min-h-11"
              maxLength={300}
              value={row.note}
              disabled={disabled}
              onChange={(event) => onChange({ note: event.currentTarget.value })}
            />
          </div>
        )}
      </div>
      {(ambiguous || approvedOff) && (
        <div
          className={cn(
            "col-span-full flex flex-wrap items-center gap-x-4 text-xs",
            !expanded && !approvedOff && "@max-[51rem]/roster:hidden",
          )}
        >
          {approvedOff && (
            <p className="font-medium text-destructive">
              Tiene un compensatorio aprobado para esta fecha.
            </p>
          )}
          {ambiguous && (
            <span
              className={cn(
                "inline-flex min-h-11 items-center gap-2",
                !expanded && "@max-[51rem]/roster:hidden",
              )}
            >
              <input
                id={id("next-day")}
                type="checkbox"
                className="size-4"
                checked={row.endsNextDay}
                disabled={disabled}
                onChange={(event) => onChange({ endsNextDay: event.currentTarget.checked })}
              />
              <label htmlFor={id("next-day")} className="!not-sr-only text-foreground">
                Sale al día siguiente
              </label>
            </span>
          )}
        </div>
      )}
    </li>
  );
}

function EntryTable({
  entries,
  name,
  busy,
  onTrip,
}: {
  entries: RosterEntry[];
  name: (staffId: string) => string;
  busy: boolean;
  onTrip?: (staffId: string) => void;
}) {
  const sorted = byUnit(entries);
  const notes = entries.some((entry) => entry.note);
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/50 text-xs">
          <tr>
            <th className="w-24 p-2">Móvil</th>
            <th className="p-2">Agente</th>
            <th className="p-2 @max-[36rem]/roster:hidden">Horario</th>
            <th className="p-2 text-right">Horas</th>
            {notes && <th className="p-2">Nota</th>}
            {onTrip && (
              <th className="w-12 p-2">
                <span className="sr-only">Viaje o evento</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y">
          {sorted.map((entry, index) => {
            const worked = entry.startMinute !== null && entry.endMinute !== null;
            const repeated = index > 0 && sorted[index - 1]!.unit === entry.unit;
            const agent = name(entry.staffId);
            return (
              <tr key={index}>
                <td className="p-2 font-medium">
                  <span className={repeated ? "sr-only" : undefined}>{entry.unit}</span>
                </td>
                <td className="p-2">{agent}</td>
                <td className="p-2 tabular-nums @max-[36rem]/roster:hidden">
                  {worked
                    ? formatShift(entry.startMinute!, entry.endMinute!)
                    : entryKindLabels[entry.kind]}
                </td>
                <td className="p-2 text-right tabular-nums">
                  {formatHours(worked ? entry.endMinute! - entry.startMinute! : 0)}
                </td>
                {notes && <td className="p-2 text-muted-foreground">{entry.note}</td>}
                {onTrip && (
                  <td className="px-1 py-0 text-right">
                    {!isAbsence(entry.kind) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-11"
                        aria-label={`Cargar viaje o evento de ${agent}`}
                        title="Cargar viaje o evento"
                        disabled={busy}
                        onClick={() => onTrip(entry.staffId)}
                      >
                        <Plane aria-hidden="true" className="size-4" />
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
