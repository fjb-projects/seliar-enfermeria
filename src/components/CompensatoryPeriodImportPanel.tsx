import { Fragment, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { recordCompensatoryPeriod } from "@/lib/compensatory-period.functions";
import {
  buildPeriodPayload,
  describePeriodDetail,
  formatDetailHours,
  parsePeriodImportFile,
  planPeriodImport,
  registerPeriodRows,
  signedDetailHours,
  type PeriodAdjustment,
  type PeriodImportStaff,
  type PeriodRowResult,
  type PlannedPeriodRow,
} from "@/lib/compensatory-period-import";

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

type RecordPeriod = (input: { data: ReturnType<typeof buildPeriodPayload> }) => Promise<unknown>;

const hours = (minutes: number) => formatDetailHours(minutes / 60);

type AdjustmentDraft = { net: string; reason: string };

/** "40", "40,5" or "40.5" hours as whole minutes; null when it is not a number of hours. */
function parseHoursText(value: string): number | null {
  const text = value.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  return Math.round(Number(text) * 60);
}

const hoursText = (minutes: number) =>
  String(Math.round((minutes / 60) * 100) / 100).replace(".", ",");

const inputClass = "h-8 rounded border bg-background px-2 text-sm";

export function CompensatoryPeriodImportPanel({
  staff,
  currentYear,
  initialText,
  initialAdjustments,
  record = recordCompensatoryPeriod,
  onSaved,
  onBusyChange,
}: {
  staff: PeriodImportStaff[];
  currentYear: number;
  initialText?: string;
  initialAdjustments?: Record<number, AdjustmentDraft>;
  record?: RecordPeriod;
  onSaved?: () => void | Promise<unknown>;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [text, setText] = useState(initialText ?? "");
  const [fileName, setFileName] = useState("");
  const [assignments, setAssignments] = useState<Record<number, string>>({});
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [drafts, setDrafts] = useState<Record<number, AdjustmentDraft>>(initialAdjustments ?? {});
  const [results, setResults] = useState<Record<number, PeriodRowResult>>({});
  const [running, setRunning] = useState(false);
  const operations = useRef(new Map<number, { fingerprint: string; id: string }>());

  const parsed = useMemo(() => (text ? parsePeriodImportFile(text) : null), [text]);
  const adjustments = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(drafts).map(([index, draft]): [string, PeriodAdjustment] => [
          index,
          { netMinutes: parseHoursText(draft.net), reason: draft.reason },
        ]),
      ),
    [drafts],
  );
  const plan = useMemo(
    () =>
      parsed?.ok
        ? planPeriodImport(parsed.file, staff, { currentYear, assignments, adjustments })
        : null,
    [parsed, staff, currentYear, assignments, adjustments],
  );
  const pending = (row: PlannedPeriodRow) => row.status === "ready" && !results[row.index]?.ok;
  const selected = plan ? plan.rows.filter((row) => pending(row) && !excluded.has(row.index)) : [];
  const done = Object.values(results);

  useEffect(() => onBusyChange?.(running), [running, onBusyChange]);

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setAssignments({});
    setExcluded(new Set());
    setDrafts({});
    setResults({});
    operations.current.clear();
    setText(await file.text());
  }

  function operationIdFor(row: PlannedPeriodRow) {
    const fingerprint = JSON.stringify([
      row.staffId,
      row.generatedMinutes,
      row.externalTakenMinutes,
      row.reason,
    ]);
    const known = operations.current.get(row.index);
    if (known?.fingerprint === fingerprint) return known.id;
    const id = globalThis.crypto.randomUUID();
    operations.current.set(row.index, { fingerprint, id });
    return id;
  }

  async function register() {
    if (!parsed?.ok || !selected.length) return;
    setRunning(true);
    try {
      await registerPeriodRows(selected, {
        year: parsed.file.year,
        month: parsed.file.month,
        record: (payload) => record({ data: payload }),
        operationIdFor,
        onResult: (index, result) => setResults((current) => ({ ...current, [index]: result })),
      });
      await onSaved?.();
    } finally {
      setRunning(false);
    }
  }

  function toggle(index: number) {
    setExcluded((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function editDraft(index: number, change: Partial<AdjustmentDraft> | null, fallbackNet = 0) {
    setDrafts((current) => {
      const next = { ...current };
      if (change === null) delete next[index];
      else next[index] = { net: hoursText(fallbackNet), reason: "", ...current[index], ...change };
      return next;
    });
  }

  const activeStaff = [...staff]
    .filter((person) => person.isActive)
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Registra un período por agente para el mes del archivo, con el detalle (viajes,
        compensatorios tomados y feriados) como motivo. Cada fila usa la misma operación que el
        registro manual: no se duplica un mes ya registrado y se puede revertir desde la ficha del
        agente. Si un neto no coincide, conciliá la fila con el neto correcto y su motivo: la
        diferencia queda como una línea de conciliación en el detalle.
      </p>
      <div className="space-y-1">
        <label className="text-sm font-medium" htmlFor="period-import-file">
          Archivo mensual (JSON)
        </label>
        <input
          id="period-import-file"
          type="file"
          accept="application/json,.json"
          className="block text-sm"
          disabled={running}
          onChange={(event) => void loadFile(event)}
        />
        {fileName && <p className="text-xs text-muted-foreground">{fileName}</p>}
      </div>

      {parsed && !parsed.ok && (
        <p role="alert" className="text-sm text-destructive">
          {parsed.error}
        </p>
      )}

      {parsed?.ok && plan && (
        <>
          <div className="space-y-1">
            <p className="font-medium">
              {monthNames[parsed.file.month - 1]} {parsed.file.year} · {plan.rows.length} filas
            </p>
            {parsed.file.source && (
              <p className="text-xs text-muted-foreground">Fuente: {parsed.file.source}</p>
            )}
            {plan.fileIssues.map((issue) => (
              <p key={issue} role="alert" className="text-sm text-destructive">
                {issue}
              </p>
            ))}
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs">
                <tr>
                  <th className="p-2">Registrar</th>
                  <th className="p-2">Agente</th>
                  <th className="p-2">Generadas</th>
                  <th className="p-2">Tomadas</th>
                  <th className="p-2">Neto</th>
                  <th className="p-2">Estado y detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {plan.rows.map((row) => {
                  const result = results[row.index];
                  const draft = drafts[row.index];
                  const editable = !running && !result?.ok;
                  return (
                    <Fragment key={row.index}>
                      <tr className="align-top">
                        <td className="p-2">
                          <input
                            type="checkbox"
                            aria-label={`Registrar ${row.name}`}
                            checked={pending(row) && !excluded.has(row.index)}
                            disabled={running || !pending(row)}
                            onChange={() => toggle(row.index)}
                          />
                        </td>
                        <td className="p-2">
                          <span className="block font-medium">{row.name}</span>
                          <span className="block text-xs text-muted-foreground">
                            DNI {row.dni ?? "sin dato"}
                            {row.staffName ? ` · ${row.staffName}` : ""}
                          </span>
                          {(!row.dni || !row.staffId || row.assigned) && !result?.ok && (
                            <select
                              aria-label={`Agente para ${row.name}`}
                              className="mt-1 max-w-56 rounded border bg-background p-1 text-xs"
                              value={assignments[row.index] ?? ""}
                              disabled={running}
                              onChange={(event) =>
                                setAssignments((current) => {
                                  const next = { ...current };
                                  if (event.target.value) next[row.index] = event.target.value;
                                  else delete next[row.index];
                                  return next;
                                })
                              }
                            >
                              <option value="">Elegir agente…</option>
                              {activeStaff.map((person) => (
                                <option key={person.id} value={person.id}>
                                  {person.name} · {person.dni}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td className="p-2 tabular-nums">{hours(row.generatedMinutes)}</td>
                        <td className="p-2 tabular-nums">
                          {hours(row.externalTakenMinutes)}
                          {row.capped && (
                            <span className="block text-xs text-muted-foreground">
                              ajustadas al piso cero
                            </span>
                          )}
                        </td>
                        <td className="p-2 tabular-nums">
                          {row.adjustmentMinutes !== 0 && (
                            <s className="block text-xs text-muted-foreground">
                              {hours(row.originalNetMinutes)}
                            </s>
                          )}
                          <span className={row.adjustmentMinutes ? "font-medium" : undefined}>
                            {hours(row.netMinutes)}
                          </span>
                          {row.adjustmentMinutes !== 0 && (
                            <span className="block text-xs text-muted-foreground">
                              Conciliación {signedDetailHours(row.adjustmentMinutes / 60)}
                            </span>
                          )}
                          {!draft && editable && (
                            <Button
                              type="button"
                              variant="ghost"
                              className="mt-1 h-7 px-2 text-xs"
                              aria-label={`Conciliar neto de ${row.name}`}
                              onClick={() => editDraft(row.index, {}, row.netMinutes)}
                            >
                              Conciliar
                            </Button>
                          )}
                        </td>
                        <td className="max-w-96 space-y-1 p-2 text-xs">
                          <p
                            className={
                              result ? (result.ok ? "font-medium" : "text-destructive") : undefined
                            }
                          >
                            {result
                              ? result.message
                              : row.status === "ready"
                                ? "Lista para registrar"
                                : row.issues.join(" ")}
                          </p>
                          {row.detail && (
                            <details>
                              <summary className="cursor-pointer text-muted-foreground">
                                Ver detalle
                              </summary>
                              {describePeriodDetail(row.detail).map((line) => (
                                <span key={line} className="block">
                                  {line}
                                </span>
                              ))}
                            </details>
                          )}
                        </td>
                      </tr>
                      {draft && (
                        <tr className="bg-muted/30">
                          <td className="p-2" />
                          <td colSpan={5} className="p-2">
                            <div className="flex flex-wrap items-end gap-2 text-xs">
                              <label className="flex flex-col gap-1">
                                Neto conciliado (h)
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  className={`${inputClass} w-24 tabular-nums`}
                                  value={draft.net}
                                  disabled={!editable}
                                  onChange={(event) =>
                                    editDraft(row.index, { net: event.currentTarget.value })
                                  }
                                />
                              </label>
                              <label className="flex min-w-48 flex-1 flex-col gap-1">
                                Motivo de la conciliación
                                <input
                                  type="text"
                                  maxLength={200}
                                  className={inputClass}
                                  value={draft.reason}
                                  disabled={!editable}
                                  placeholder="Por ejemplo: viaje cargado dos veces"
                                  onChange={(event) =>
                                    editDraft(row.index, { reason: event.currentTarget.value })
                                  }
                                />
                              </label>
                              {editable && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  className="h-8 px-2 text-xs"
                                  onClick={() => editDraft(row.index, null)}
                                >
                                  Quitar conciliación
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {done.length > 0 && (
            <p role="status" className="text-sm">
              Registrados {done.filter((item) => item.ok).length} · con error{" "}
              {done.filter((item) => !item.ok).length}.
            </p>
          )}
          <Button
            type="button"
            className="min-h-11"
            disabled={running || !selected.length}
            onClick={() => void register()}
          >
            {running ? "Registrando…" : `Registrar seleccionados (${selected.length})`}
          </Button>
        </>
      )}
    </div>
  );
}
