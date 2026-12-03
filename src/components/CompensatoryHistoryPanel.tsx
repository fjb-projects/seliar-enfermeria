import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ChevronRight, Download, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CompensatoryReasonText } from "@/components/CompensatoryReasonText";
import {
  getCompensatoryHistory,
  reverseCompensatoryMovement,
  type LedgerView,
  type StaffAuditView,
  type StaffView,
} from "@/lib/compensatory-bank.functions";
import {
  listCompensatoryPeriods,
  reverseCompensatoryPeriod,
} from "@/lib/compensatory-period.functions";
import {
  canReverseCompensatoryHistoryMovement,
  buildCompensatoryHistoryCsv,
  buildCompensatoryHistoryRows,
  compensatoryRequestActionLabel,
  describeStaffAuditChanges,
  formatHistoryDate,
  formatHistoryHours,
  historyImpactTotal,
  type CompensatoryHistoryRequest,
  type CompensatoryHistoryRow,
} from "@/lib/compensatory-history-view";
import type { CompensatoryPeriod } from "@/lib/compensatory-period.functions";

type HistoryApi = {
  getHistory: typeof getCompensatoryHistory;
  listPeriods: typeof listCompensatoryPeriods;
  reversePeriod: typeof reverseCompensatoryPeriod;
  reverseMovement: typeof reverseCompensatoryMovement;
};

const defaultApi: HistoryApi = {
  getHistory: getCompensatoryHistory,
  listPeriods: listCompensatoryPeriods,
  reversePeriod: reverseCompensatoryPeriod,
  reverseMovement: reverseCompensatoryMovement,
};

export type CompensatoryHistoryPanelRequest = CompensatoryHistoryRequest;

type LoadedHistory = {
  entries: LedgerView[];
  periods: CompensatoryPeriod[];
  changes: StaffAuditView[];
};

const filterControlClass =
  "h-9 rounded-md border bg-background px-2 text-sm text-foreground max-[620px]:min-h-11";

export async function refreshParentAfterConfirmedWrite(onSaved?: () => void | Promise<void>) {
  try {
    await onSaved?.();
    return true;
  } catch {
    return false;
  }
}

function operationId() {
  return globalThis.crypto.randomUUID();
}

function today() {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values["year"]}-${values["month"]}-${values["day"]}`;
}

function errorMessage(cause: unknown) {
  return cause instanceof Error && cause.message.trim()
    ? cause.message
    : "No se pudo cargar el historial. Inténtalo nuevamente.";
}

function downloadCsv(csv: string, staffName: string) {
  const blob = new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `historial-horas-${staffName.trim().replace(/[^\p{L}\p{N}-]+/gu, "-")}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function impactClass(row: CompensatoryHistoryRow) {
  if (row.balanceImpactMinutes === null || row.balanceImpactMinutes === 0)
    return "text-muted-foreground";
  if (row.reversed) return "text-muted-foreground line-through";
  return row.balanceImpactMinutes > 0 ? "text-[color:var(--success)]" : "text-destructive";
}

async function loadHistory(api: HistoryApi, staffId: string): Promise<LoadedHistory> {
  const currentYear = new Date().getFullYear();
  const years = Array.from(
    { length: Math.max(0, currentYear - 2024 + 1) },
    (_, index) => 2024 + index,
  );
  const [history, periodResults] = await Promise.all([
    api.getHistory({ data: { staffId } }),
    Promise.all(
      years.map((requestedYear) => api.listPeriods({ data: { staffId, year: requestedYear } })),
    ),
  ]);
  return {
    entries: history.entries,
    changes: history.changes,
    periods: periodResults.flatMap((result) => result.periods),
  };
}

export function CompensatoryHistoryPanel({
  staff,
  requests = [],
  serviceDay,
  api: overrides,
  initialHistory,
  initialReversal,
  onSaved,
  onBusyChange,
  onOpenRequest,
}: {
  staff: StaffView;
  requests?: readonly CompensatoryHistoryPanelRequest[];
  serviceDay?: string | undefined;
  api?: Partial<HistoryApi>;
  /** Already loaded history; skips the first fetch. */
  initialHistory?: LoadedHistory;
  /** Opens a reversal form on mount, with the error of a previous attempt. */
  initialReversal?: { sourceId: string; error?: string };
  onSaved?: () => void | Promise<void>;
  onBusyChange?: (busy: boolean) => void;
  onOpenRequest?: (requestId: string) => void;
}) {
  const api = useMemo(() => ({ ...defaultApi, ...overrides }), [overrides]);
  const [entries, setEntries] = useState<LedgerView[]>(initialHistory?.entries ?? []);
  const [periods, setPeriods] = useState<CompensatoryPeriod[]>(initialHistory?.periods ?? []);
  const [audits, setAudits] = useState<StaffAuditView[]>(initialHistory?.changes ?? []);
  const [loading, setLoading] = useState(!initialHistory);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState("");
  const [year, setYear] = useState("all");
  const [kind, setKind] = useState("all");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [reversingSourceId, setReversingSourceId] = useState(initialReversal?.sourceId ?? "");
  const [actionError, setActionError] = useState(initialReversal?.error ?? "");
  const [reason, setReason] = useState("");
  const [movementDate, setMovementDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(Boolean(initialReversal?.error));
  const requestSequence = useRef(0);
  const skipFirstLoad = useRef(Boolean(initialHistory));
  const reasonInput = useRef<HTMLInputElement>(null);
  const pendingReversal = useRef<{ fingerprint: string; id: string } | null>(null);

  useEffect(() => {
    onBusyChange?.(saving || uncertain);
  }, [saving, uncertain, onBusyChange]);

  useEffect(() => {
    if (skipFirstLoad.current) {
      skipFirstLoad.current = false;
      return;
    }
    const sequence = ++requestSequence.current;
    setLoading(true);
    setLoadError("");
    setNotice("");
    setEntries([]);
    setPeriods([]);
    setAudits([]);
    void loadHistory(api, staff.id)
      .then((history) => {
        if (requestSequence.current !== sequence) return;
        setEntries(history.entries);
        setAudits(history.changes);
        setPeriods(history.periods);
      })
      .catch((cause: unknown) => {
        if (requestSequence.current === sequence) setLoadError(errorMessage(cause));
      })
      .finally(() => {
        if (requestSequence.current === sequence) setLoading(false);
      });
    return () => {
      requestSequence.current += 1;
    };
  }, [api, staff.id, reloadKey]);

  useEffect(() => {
    if (reversingSourceId) reasonInput.current?.focus();
  }, [reversingSourceId]);

  const allRows = useMemo(
    () => buildCompensatoryHistoryRows({ periods, entries, requests, serviceDay }),
    [periods, entries, requests, serviceDay],
  );
  const years = useMemo(
    () => [...new Set(allRows.map((row) => row.year))].sort((a, b) => b - a),
    [allRows],
  );
  const filtered = year !== "all" || kind !== "all";
  const rows = allRows.filter(
    (row) => (year === "all" || row.year === Number(year)) && (kind === "all" || row.kind === kind),
  );
  const total = historyImpactTotal(rows);
  const busy = saving || uncertain;

  async function refreshHistory() {
    const history = await loadHistory(api, staff.id);
    setEntries(history.entries);
    setAudits(history.changes);
    setPeriods(history.periods);
    setLoadError("");
  }

  function openReversal(sourceId: string) {
    setReversingSourceId(sourceId);
    setReason("");
    setMovementDate(today());
    setActionError("");
    pendingReversal.current = null;
  }

  async function confirmReversal(
    event: FormEvent<HTMLFormElement>,
    target:
      { kind: "period"; period: CompensatoryPeriod } | { kind: "movement"; entry: LedgerView },
  ) {
    event.preventDefault();
    const cleanReason = reason.trim();
    if (!cleanReason || saving || !staff.isActive) return;
    if (target.kind === "movement" && !movementDate) return;
    const fingerprint = JSON.stringify(
      target.kind === "period"
        ? { staffId: staff.id, periodId: target.period.id, reason: cleanReason }
        : {
            staffId: staff.id,
            entryId: target.entry.id,
            reason: cleanReason,
            effectiveDate: movementDate,
          },
    );
    if (pendingReversal.current?.fingerprint !== fingerprint) {
      pendingReversal.current = { fingerprint, id: operationId() };
    }
    setSaving(true);
    setUncertain(true);
    setActionError("");
    setNotice("");
    try {
      if (target.kind === "period") {
        await api.reversePeriod({
          data: {
            operationId: pendingReversal.current.id,
            staffId: staff.id,
            periodId: target.period.id,
            reason: cleanReason,
          },
        });
      } else {
        await api.reverseMovement({
          data: {
            staffId: staff.id,
            entryId: target.entry.id,
            reason: cleanReason,
            effectiveDate: movementDate,
            clientOperationId: pendingReversal.current.id,
          },
        });
      }
    } catch (cause) {
      setActionError(
        `${errorMessage(cause)} Conservamos la operación para reintentar sin duplicar la reversión.`,
      );
      setSaving(false);
      return;
    }
    pendingReversal.current = null;
    setUncertain(false);
    setReversingSourceId("");
    setReason("");
    const done =
      target.kind === "period"
        ? "Período revertido. Se conservó su registro y la revisión de auditoría."
        : "Movimiento revertido con un nuevo asiento; el original se conserva.";
    setNotice(done);
    const callbackRefreshed = await refreshParentAfterConfirmedWrite(onSaved);
    try {
      await refreshHistory();
      if (!callbackRefreshed) setNotice(`${done} La vista contenedora no pudo refrescarse.`);
    } catch (cause) {
      setLoadError(
        `La reversión se confirmó, pero el historial no se pudo actualizar. ${errorMessage(cause)}`,
      );
    } finally {
      setSaving(false);
    }
  }

  function toggle(rowId: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  }

  const allExpanded = rows.length > 0 && rows.every((row) => expanded.has(row.id));

  return (
    <section className="min-w-0 space-y-3" aria-labelledby="compensatory-history-title">
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2 id="compensatory-history-title" className="text-base font-semibold">
            Historial de horas<span className="sr-only"> de {staff.name}</span>
          </h2>
          {!loading && !loadError && rows.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {rows.length} {rows.length === 1 ? "registro" : "registros"} · Suma del filtro{" "}
              <strong className="font-semibold tabular-nums text-foreground">
                {formatHistoryHours(total, { signed: true })}
              </strong>
              {!filtered &&
                (total === staff.balanceMinutes
                  ? " · Coincide con el saldo actual."
                  : ` · No coincide con el saldo actual (${formatHistoryHours(staff.balanceMinutes)}).`)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            Año
            <select
              aria-label="Filtrar historial por año"
              className={filterControlClass}
              value={year}
              onChange={(event) => setYear(event.currentTarget.value)}
            >
              <option value="all">Todos</option>
              {years.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            Tipo
            <select
              aria-label="Filtrar historial por tipo"
              className={filterControlClass}
              value={kind}
              onChange={(event) => setKind(event.currentTarget.value)}
            >
              <option value="all">Todos</option>
              <option value="period">Períodos</option>
              <option value="movement">Movimientos</option>
              <option value="request">Solicitudes</option>
            </select>
          </label>
          <Button
            type="button"
            variant="outline"
            className="h-9 max-[620px]:min-h-11"
            disabled={loading || Boolean(loadError) || rows.length === 0}
            onClick={() => downloadCsv(buildCompensatoryHistoryCsv(rows), staff.name)}
          >
            <Download aria-hidden="true" />
            {filtered ? "Descargar CSV filtrado" : "Descargar CSV"}
          </Button>
        </div>
      </header>

      {notice && (
        <p role="status" className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
          {notice}
        </p>
      )}
      {!staff.isActive && (
        <p className="text-sm text-muted-foreground">
          Agente inactivo: reactivalo para revertir registros.
        </p>
      )}

      {loading ? (
        <p role="status" className="py-6 text-center text-sm text-muted-foreground">
          Cargando historial…
        </p>
      ) : loadError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-md border border-destructive/40 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <p>{loadError} No se puede mostrar ni descargar un historial incompleto.</p>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 shrink-0"
            onClick={() => setReloadKey((key) => key + 1)}
          >
            Volver a cargar
          </Button>
        </div>
      ) : allRows.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          Todavía no hay registros de horas para {staff.name}.
        </p>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          <p>No hay registros para estos filtros.</p>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            onClick={() => {
              setYear("all");
              setKind("all");
            }}
          >
            Quitar filtros
          </Button>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[40rem] text-sm">
              <caption className="sr-only">Libro de horas de {staff.name}</caption>
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="w-28 px-3 py-2 text-left font-medium">
                    Fecha
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Concepto
                  </th>
                  <th scope="col" className="w-24 px-3 py-2 text-right font-medium">
                    Impacto
                  </th>
                  <th scope="col" className="w-32 px-3 py-2 text-right font-medium">
                    Saldo resultante
                  </th>
                  <th scope="col" className="px-3 py-1 text-right font-medium">
                    <span className="sr-only">Acciones · </span>
                    <button
                      type="button"
                      className="min-h-8 rounded px-1 hover:text-foreground hover:underline"
                      onClick={() =>
                        setExpanded(allExpanded ? new Set() : new Set(rows.map((row) => row.id)))
                      }
                    >
                      {allExpanded ? "Cerrar todos" : "Abrir todos"}
                      <span className="sr-only"> los detalles</span>
                    </button>
                  </th>
                </tr>
              </thead>
              {rows.map((row) => {
                const period =
                  row.kind === "period"
                    ? periods.find((item) => item.id === row.sourceId)
                    : undefined;
                const movement =
                  row.kind === "movement"
                    ? entries.find((item) => item.id === row.sourceId)
                    : undefined;
                const request =
                  row.kind === "request"
                    ? requests.find((item) => item.id === row.sourceId)
                    : undefined;
                const canReverse =
                  staff.isActive &&
                  (period?.status === "active" ||
                    Boolean(movement && canReverseCompensatoryHistoryMovement(movement, entries)));
                const isOpen = expanded.has(row.id);
                const reversing = reversingSourceId === row.sourceId && canReverse;
                const detailId = `history-detail-${row.id.replace(/[^a-zA-Z0-9-]/g, "-")}`;
                return (
                  <tbody key={row.id} className="border-t">
                    <tr className="align-middle">
                      <td className="whitespace-nowrap px-3 py-1.5 tabular-nums text-muted-foreground">
                        <time dateTime={row.date}>{formatHistoryDate(row.date)}</time>
                      </td>
                      <th scope="row" className="px-3 py-1 text-left font-normal">
                        <div className="flex flex-wrap items-center gap-x-2">
                          <button
                            type="button"
                            className="flex min-h-9 items-center gap-1 text-left font-medium hover:underline max-[620px]:min-h-11"
                            aria-expanded={isOpen}
                            aria-controls={detailId}
                            onClick={() => toggle(row.id)}
                          >
                            <ChevronRight
                              aria-hidden="true"
                              className={`size-4 shrink-0 transition-transform ${isOpen ? "rotate-90" : ""}`}
                            />
                            {row.label}
                          </button>
                          {row.reversed && (
                            <span className="rounded border px-1.5 py-0.5 text-xs font-medium">
                              Revertido
                            </span>
                          )}
                        </div>
                        {row.summary && (
                          <span className="block pb-1 pl-5 text-xs text-muted-foreground">
                            {row.summary}
                          </span>
                        )}
                      </th>
                      <td
                        className={`whitespace-nowrap px-3 py-1.5 text-right font-medium tabular-nums ${impactClass(row)}`}
                      >
                        {row.balanceImpactMinutes === null ? (
                          <>
                            <span aria-hidden="true">—</span>
                            <span className="sr-only">Sin efecto en el saldo</span>
                          </>
                        ) : (
                          formatHistoryHours(row.balanceImpactMinutes, { signed: true })
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">
                        {row.balanceAfterMinutes === null ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          formatHistoryHours(row.balanceAfterMinutes)
                        )}
                      </td>
                      <td className="px-3 py-1 text-right">
                        {canReverse && (
                          <Button
                            type="button"
                            variant="ghost"
                            className="h-9 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive max-[620px]:min-h-11"
                            aria-label={`Revertir ${row.label}`}
                            disabled={busy}
                            onClick={() => openReversal(row.sourceId)}
                          >
                            <Undo2 aria-hidden="true" />
                            Revertir
                          </Button>
                        )}
                        {request && onOpenRequest && (
                          <Button
                            type="button"
                            variant="ghost"
                            className="h-9 px-2 max-[620px]:min-h-11"
                            disabled={busy}
                            onClick={() => onOpenRequest(request.id)}
                          >
                            {compensatoryRequestActionLabel(
                              request.phase,
                              request.requestedDate,
                              serviceDay,
                            )}
                          </Button>
                        )}
                      </td>
                    </tr>
                    <tr id={detailId} hidden={!isOpen}>
                      <td colSpan={5} className="bg-muted/30 px-3 pb-3 pl-8 pt-1">
                        <dl className="grid gap-3 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                          {row.reason && (
                            <div className="min-w-0">
                              <dt className="text-xs text-muted-foreground">Detalle</dt>
                              <dd className="break-words">
                                <CompensatoryReasonText reason={row.reason} />
                              </dd>
                            </div>
                          )}
                          <div className="space-y-2">
                            {row.periodNetMinutes !== null && (
                              <div>
                                <dt className="text-xs text-muted-foreground">Neto del período</dt>
                                <dd className="tabular-nums">
                                  {formatHistoryHours(row.periodNetMinutes)}
                                </dd>
                              </div>
                            )}
                            <div>
                              <dt className="text-xs text-muted-foreground">Registrado por</dt>
                              <dd>{row.actor || "No informado"}</dd>
                            </div>
                          </div>
                        </dl>
                        <details className="mt-2 text-xs text-muted-foreground">
                          <summary className="min-h-8 cursor-pointer">Datos de soporte</summary>
                          <p className="break-all">Identificador: {row.sourceId}</p>
                          {row.revision !== null && <p>Revisión del período: {row.revision}</p>}
                        </details>
                      </td>
                    </tr>
                    {reversing && (period || movement) && (
                      <tr>
                        <td colSpan={5} className="px-3 pb-3 pl-8">
                          <form
                            className="grid min-w-0 gap-2 rounded-md border border-destructive/40 p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end"
                            onSubmit={(event) =>
                              void confirmReversal(
                                event,
                                period
                                  ? { kind: "period", period }
                                  : { kind: "movement", entry: movement! },
                              )
                            }
                          >
                            <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                              <label
                                className="min-w-0 space-y-1 text-sm font-medium"
                                htmlFor={`reversal-reason-${detailId}`}
                              >
                                Motivo de reversión
                                <Input
                                  ref={reasonInput}
                                  id={`reversal-reason-${detailId}`}
                                  className="min-h-11"
                                  value={reason}
                                  onChange={(event) => setReason(event.currentTarget.value)}
                                  maxLength={1000}
                                  required
                                  disabled={saving}
                                />
                              </label>
                              {movement && (
                                <label
                                  className="space-y-1 text-sm font-medium"
                                  htmlFor={`reversal-date-${detailId}`}
                                >
                                  Fecha efectiva
                                  <Input
                                    id={`reversal-date-${detailId}`}
                                    className="min-h-11"
                                    type="date"
                                    value={movementDate}
                                    onChange={(event) => setMovementDate(event.currentTarget.value)}
                                    required
                                    disabled={saving}
                                  />
                                </label>
                              )}
                            </div>
                            <Button
                              type="submit"
                              variant="destructive"
                              className="min-h-11"
                              disabled={
                                saving || !reason.trim() || (Boolean(movement) && !movementDate)
                              }
                            >
                              {saving
                                ? "Confirmando…"
                                : uncertain
                                  ? "Reintentar reversión"
                                  : "Confirmar reversión"}
                            </Button>
                            {!uncertain && (
                              <Button
                                type="button"
                                variant="ghost"
                                className="min-h-11"
                                disabled={saving}
                                onClick={() => setReversingSourceId("")}
                              >
                                Cancelar
                              </Button>
                            )}
                            {actionError && (
                              <p role="alert" className="text-sm text-destructive sm:col-span-3">
                                {actionError}
                              </p>
                            )}
                            <p className="text-xs text-muted-foreground sm:col-span-3">
                              {period
                                ? "Confirmar agrega un movimiento inverso auditado; el período y sus revisiones se conservan."
                                : "La reversión se agrega como un movimiento nuevo; el original permanece en el historial."}
                            </p>
                          </form>
                        </td>
                      </tr>
                    )}
                  </tbody>
                );
              })}
            </table>
          </div>
        </>
      )}

      <details className="rounded-lg border bg-card">
        <summary className="min-h-9 cursor-pointer px-4 py-2 text-sm font-medium max-[620px]:min-h-11">
          Auditoría del perfil · {audits.length} {audits.length === 1 ? "cambio" : "cambios"}
        </summary>
        <div className="px-4 pb-4 text-sm">
          {audits.length ? (
            <ul className="space-y-3">
              {audits.map((audit) => {
                const changes = describeStaffAuditChanges(audit.before, audit.after);
                return (
                  <li key={audit.id} className="border-b pb-3">
                    <p className="font-medium">
                      {formatHistoryDate(audit.createdAt)} · {audit.actorName}
                    </p>
                    <p className="text-muted-foreground">{audit.reason}</p>
                    {changes.length ? (
                      <dl className="mt-1 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_minmax(0,1fr)]">
                        {changes.map((change) => (
                          <div key={change.label} className="contents">
                            <dt className="text-muted-foreground">{change.label}</dt>
                            <dd>
                              {change.before} → {change.after}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <p className="text-muted-foreground">Sin cambios de datos.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-muted-foreground">No hay cambios de perfil registrados.</p>
          )}
        </div>
      </details>
    </section>
  );
}
