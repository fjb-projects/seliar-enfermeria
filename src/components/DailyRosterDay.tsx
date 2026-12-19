import { useEffect, useState, type FormEvent } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import { CompensatoryAgentInput } from "@/components/CompensatoryAgentInput";
import type { DailyRosterApi, RunWrite } from "@/components/DailyRosterWorkspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  draftFromEntry,
  entriesFromDrafts,
  entryKindLabels,
  formatDay,
  formatHours,
  formatShift,
  isAbsence,
  shiftMinutes,
  staffOptions,
  type RosterDraft,
} from "@/lib/daily-roster-draft";
import type { RosterDayView, RosterEntry, RosterStaff } from "@/lib/daily-roster.server";
import { addOperationalDays } from "@/lib/efa-staffing-plan.date";
import { cn } from "@/lib/utils";

type Mode = "plan" | "confirm" | "view" | "correct";

let nextKey = 0;
const newKey = () => `row-${++nextKey}`;
const toDrafts = (entries: RosterEntry[]) => entries.map((item) => draftFromEntry(item, newKey()));

const unitSuggestions = ["M2", "M3", "M9", "M11", "M15", "M26", "Monte Vera", "Flotantes"];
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
  name,
  api,
  busy,
  run,
  onDirty,
}: {
  day: RosterDayView;
  today: string;
  staff: RosterStaff[];
  name: (staffId: string) => string;
  api: DailyRosterApi;
  busy: boolean;
  run: RunWrite;
  onDirty: (dirty: boolean) => void;
}) {
  const { date, roster } = day;
  const [mode, setMode] = useState<Mode>(
    !roster ? "plan" : roster.status === "confirmed" ? "view" : date < today ? "confirm" : "plan",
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
        : "Previsto. Todavía no suma al acumulado.";
  const title = (
    <div>
      <h3 id="roster-day-heading" className="text-base font-semibold">
        {headings[mode]} {mode === "view" ? "el" : "del"} {formatDay(date)}
      </h3>
      <p className="text-sm text-muted-foreground">{status}</p>
    </div>
  );

  if (mode === "view" && roster)
    return (
      <section aria-labelledby="roster-day-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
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
        <EntryTable entries={roster.worked} name={name} />
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-medium">Ver lo previsto</summary>
          <EntryTable entries={roster.planned} name={name} />
        </details>
      </section>
    );

  return (
    <section aria-labelledby="roster-day-heading" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {title}
        <div className="flex flex-wrap gap-2">
          {mode === "plan" && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 gap-2"
              disabled={locked}
              onClick={() => void copyCycle()}
            >
              <Copy aria-hidden="true" className="size-4" />
              {copying ? "Copiando…" : `Copiar del ${formatDay(sourceDate)}`}
            </Button>
          )}
          {roster?.status === "planned" && date <= today && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={locked}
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

      <form onSubmit={(event) => void save(event)} className="space-y-4">
        <datalist id="roster-units">
          {unitSuggestions.map((unit) => (
            <option key={unit} value={unit} />
          ))}
        </datalist>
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
                options={staffOptions(staff, [row.staffId])}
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
        <Button
          type="button"
          variant="outline"
          className="flex min-h-11 gap-2"
          disabled={locked}
          onClick={addRow}
        >
          <Plus aria-hidden="true" className="size-4" /> Agregar agente
        </Button>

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
        {issue && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {issue}
          </p>
        )}
        <Button type="submit" className="min-h-11" disabled={locked || rows.length === 0}>
          {busy
            ? "Guardando…"
            : mode === "plan"
              ? "Guardar planificación"
              : mode === "confirm"
                ? "Confirmar parte"
                : "Guardar corrección"}
        </Button>
      </form>
    </section>
  );
}

function EntryRow({
  row,
  index,
  options,
  approvedOff,
  disabled,
  onChange,
  onRemove,
}: {
  row: RosterDraft;
  index: number;
  options: { id: string; label: string }[];
  approvedOff: boolean;
  disabled: boolean;
  onChange: (changes: Partial<RosterDraft>) => void;
  onRemove: () => void;
}) {
  const id = (field: string) => `${row.key}-${field}`;
  const absent = isAbsence(row.kind);
  const shift = absent ? null : shiftMinutes(row);
  // 07:00 to 08:00 can be one hour or a whole guard plus one: only then the day has to be said.
  const ambiguous =
    shift !== null && (shift[1] - shift[0] <= 6 * 60 || row.endsNextDay) && shift[0] < 1440;
  return (
    <li
      className={cn(
        "grid grid-cols-2 gap-x-3 gap-y-2 p-3 xl:grid-cols-[minmax(13rem,2fr)_9.5rem_8rem_7.5rem_7.5rem_minmax(8rem,1fr)_auto] xl:items-end",
        // On wide screens the first row's labels head the columns.
        index > 0 && "xl:[&_label]:sr-only",
      )}
    >
      <div className="col-span-2 xl:col-span-1">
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
        <label htmlFor={id("kind")} className="text-sm font-medium">
          Tipo
        </label>
        <select
          id={id("kind")}
          className="min-h-11 w-full rounded-md border bg-background px-3 text-sm"
          value={row.kind}
          disabled={disabled}
          onChange={(event) => {
            const kind = event.currentTarget.value as RosterDraft["kind"];
            onChange({ kind, ...(kind === "floating" && !row.unit ? { unit: "Flotantes" } : {}) });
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
        <label htmlFor={id("unit")} className="text-sm font-medium">
          Móvil
        </label>
        <Input
          id={id("unit")}
          list="roster-units"
          className="min-h-11"
          maxLength={40}
          value={row.unit}
          disabled={disabled}
          onChange={(event) => onChange({ unit: event.currentTarget.value })}
        />
      </div>
      {(["start", "end"] as const).map((field) => (
        <div key={field} className="space-y-1.5">
          <label htmlFor={id(field)} className="text-sm font-medium">
            {field === "start" ? "Entrada" : "Salida"}
          </label>
          <Input
            id={id(field)}
            type="time"
            className="min-h-11 tabular-nums"
            value={absent ? "" : row[field]}
            disabled={disabled || absent}
            onChange={(event) => onChange({ [field]: event.currentTarget.value })}
          />
        </div>
      ))}
      <div className="space-y-1.5">
        <label htmlFor={id("note")} className="text-sm font-medium">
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
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 self-end justify-self-end"
        aria-label={`Quitar fila ${index + 1}`}
        disabled={disabled}
        onClick={onRemove}
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </Button>
      {(shift || absent || approvedOff) && (
        <div className="col-span-2 flex flex-wrap items-center gap-x-4 text-xs text-muted-foreground xl:col-span-full">
          <p>
            {absent && "No suma horas."}
            {shift && `${formatHours(shift[1] - shift[0])}, de ${formatShift(...shift)}.`}
            {approvedOff && (
              <span className="font-medium text-destructive">
                {" "}
                Tiene un compensatorio aprobado para esta fecha.
              </span>
            )}
          </p>
          {ambiguous && (
            <span className="inline-flex min-h-11 items-center gap-2">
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
}: {
  entries: RosterEntry[];
  name: (staffId: string) => string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/50 text-xs">
          <tr>
            <th className="p-2">Agente</th>
            <th className="p-2">Móvil</th>
            <th className="p-2">Horario</th>
            <th className="p-2 text-right">Horas</th>
            <th className="p-2">Nota</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {entries.map((entry, index) => {
            const worked = entry.startMinute !== null && entry.endMinute !== null;
            return (
              <tr key={index}>
                <td className="p-2 font-medium">{name(entry.staffId)}</td>
                <td className="p-2">{entry.unit}</td>
                <td className="p-2 tabular-nums">
                  {worked
                    ? formatShift(entry.startMinute!, entry.endMinute!)
                    : entryKindLabels[entry.kind]}
                </td>
                <td className="p-2 text-right tabular-nums">
                  {formatHours(worked ? entry.endMinute! - entry.startMinute! : 0)}
                </td>
                <td className="p-2 text-muted-foreground">{entry.note}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
