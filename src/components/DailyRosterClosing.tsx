import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { RosterMonthNav } from "@/components/DailyRosterMonth";
import type { DailyRosterApi } from "@/components/DailyRosterWorkspace";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatHistoryHours } from "@/lib/compensatory-history-view";
import { getWorkflowOperation, type WorkflowOperation } from "@/lib/compensatory-hours-workflow";
import {
  closingConfirmation,
  closingRows,
  describeBlocker,
  type ClosingRow,
} from "@/lib/daily-roster-closing-rows";
import { formatDay } from "@/lib/daily-roster-draft";
import type { RosterClosingView } from "@/lib/daily-roster.server";

const message = (cause: unknown, fallback: string) =>
  cause instanceof Error && cause.message ? cause.message : fallback;

/** Registers the confirmed month of each agent in the compensatory bank, and reverts it. */
export function DailyRosterClosing({
  today,
  active,
  api,
  onOpenDate,
  onBusyChange,
}: {
  today: string;
  /** The tab stays mounted to keep the typed hours, and reloads each time it is opened. */
  active: boolean;
  api: DailyRosterApi;
  onOpenDate: (date: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [target, setTarget] = useState(() => {
    const previous = new Date(
      Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1),
    );
    return { year: previous.getUTCFullYear(), month: previous.getUTCMonth() + 1 };
  });
  const [view, setView] = useState<RosterClosingView | null>(null);
  const [taken, setTaken] = useState<Record<string, string>>({});
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [reverting, setReverting] = useState<ClosingRow | null>(null);
  const [reason, setReason] = useState("");
  const [revertError, setRevertError] = useState("");
  const operations = useRef(new Map<string, WorkflowOperation>());
  const request = useRef(0);

  const load = useCallback(async () => {
    const current = ++request.current;
    try {
      const result = await api.getClosing({ data: target });
      if (current !== request.current) return null;
      setView(result);
      setError("");
      return result;
    } catch (cause) {
      // Old figures must not stay on screen as if they were current.
      if (current !== request.current) return null;
      setView(null);
      setError(message(cause, "No se pudo cargar el cierre. Intentá de nuevo."));
      return null;
    }
  }, [api, target]);
  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  const work = async (action: () => Promise<void>) => {
    setBusy(true);
    onBusyChange(true);
    setSaved("");
    await action();
    const result = await load();
    setBusy(false);
    onBusyChange(false);
    return result;
  };
  const operationId = (action: string, payload: Record<string, unknown>) => {
    // Retrying the same data reuses the key, so a lost answer never duplicates the record.
    const operation = getWorkflowOperation(operations.current.get(action) ?? null, payload, () =>
      crypto.randomUUID(),
    );
    operations.current.set(action, operation);
    return operation.id;
  };

  const shown = view?.year === target.year && view.month === target.month ? view : null;
  const rows = shown ? closingRows(shown, taken) : [];
  const monthLabel = `${String(target.month).padStart(2, "0")}/${target.year}`;

  async function register(open: ClosingRow[]) {
    if (!window.confirm(closingConfirmation(open, monthLabel))) return;
    const failed: Record<string, string> = {};
    const result = await work(async () => {
      for (const row of open) {
        const payload = {
          ...target,
          staffId: row.staffId,
          externalTakenMinutes: row.externalTakenMinutes!,
          expectedGeneratedMinutes: row.ledger.generatedMinutes,
        };
        try {
          // Always a new key: after a lost answer the reload shows whether it was registered, and
          // the server accepts a single active period per agent and month.
          await api.closeMonth({ data: { ...payload, clientOperationId: crypto.randomUUID() } });
        } catch (cause) {
          failed[row.staffId] = message(cause, "No se pudo registrar. Intentá de nuevo.");
        }
      }
      setFailures(failed);
    });
    const registered = new Set(
      result?.agents.flatMap((agent) => (agent.period ? [agent.staffId] : [])),
    );
    const done = open.filter((row) =>
      result ? registered.has(row.staffId) : !failed[row.staffId],
    );
    setSaved(
      `${done.length} de ${open.length} ${open.length === 1 ? "agente registrado" : "agentes registrados"} en ${monthLabel}.`,
    );
  }

  async function revert(event: FormEvent) {
    event.preventDefault();
    const row = reverting!;
    const payload = { staffId: row.staffId, periodId: row.period!.id, reason: reason.trim() };
    const action = `revert:${payload.periodId}`;
    await work(async () => {
      try {
        await api.reversePeriod({
          data: { ...payload, operationId: operationId(action, payload) },
        });
      } catch (cause) {
        setRevertError(message(cause, "No se pudo revertir. Intentá de nuevo."));
        return;
      }
      operations.current.delete(action);
      setReverting(null);
      setSaved(
        `Cierre de ${row.name} revertido. Ya podés corregir el parte y registrarlo otra vez.`,
      );
    });
  }

  return (
    <section aria-labelledby="roster-closing-heading" className="space-y-4">
      <RosterMonthNav
        {...target}
        headingId="roster-closing-heading"
        busy={busy}
        onOpenMonth={(year, month) => {
          setTarget({ year, month });
          setTaken({});
          setFailures({});
          setSaved("");
          setError("");
        }}
      />
      <p className="max-w-[70ch] text-sm text-muted-foreground">
        Registra en Compensatorios lo que generó cada agente, menos las horas tomadas fuera de la
        app. Las solicitudes hechas en la app ya se descuentan solas: no las cargues acá.
      </p>
      <p role="status" className={saved ? "text-sm font-medium" : "sr-only"}>
        {saved}
      </p>
      {error && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => void load()}>
            Reintentar
          </Button>
        </div>
      )}
      {!shown && !error && (
        <p className="py-6 text-sm text-muted-foreground">Cargando el cierre…</p>
      )}
      {shown && (
        <ClosingTable
          view={shown}
          rows={rows}
          taken={taken}
          failures={failures}
          busy={busy}
          onTaken={(staffId, value) => setTaken((current) => ({ ...current, [staffId]: value }))}
          onOpenDate={onOpenDate}
          onRegister={(open) => void register(open)}
          onRevert={(row) => {
            setReason("");
            setRevertError("");
            setReverting(row);
          }}
        />
      )}

      <Dialog
        open={reverting !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setReverting(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revertir el cierre de {reverting?.name}</DialogTitle>
            <DialogDescription>
              Se anula el neto de {signed(reverting?.netMinutes ?? 0)} de {monthLabel}. Su saldo
              pasa de {formatHistoryHours(reverting?.balanceMinutes ?? 0)} a{" "}
              {formatHistoryHours((reverting?.balanceMinutes ?? 0) - (reverting?.netMinutes ?? 0))}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void revert(event)} className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="closing-revert-reason" className="text-sm font-medium">
                Motivo
              </label>
              <Textarea
                id="closing-revert-reason"
                required
                maxLength={500}
                value={reason}
                disabled={busy}
                onChange={(event) => setReason(event.currentTarget.value)}
              />
            </div>
            {revertError && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {revertError}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={busy}
                onClick={() => setReverting(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" className="min-h-11" disabled={busy || !reason.trim()}>
                Revertir cierre
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

const concepts = [
  ["excessMinutes", "Excedente"],
  ["holidayMinutes", "Feriado"],
  ["tripMinutes", "Viajes"],
  ["eventMinutes", "Eventos"],
] as const;
const cell = "whitespace-nowrap p-2 text-right tabular-nums";
const signed = (minutes: number | null) =>
  minutes === null ? "–" : formatHistoryHours(minutes, { signed: true });

export function ClosingTable({
  view,
  rows,
  taken,
  failures,
  busy,
  onTaken,
  onOpenDate,
  onRegister,
  onRevert,
}: {
  view: RosterClosingView;
  rows: ClosingRow[];
  taken: Record<string, string>;
  failures: Record<string, string>;
  busy: boolean;
  onTaken: (staffId: string, value: string) => void;
  onOpenDate: (date: string) => void;
  onRegister: (rows: ClosingRow[]) => void;
  onRevert: (row: ClosingRow) => void;
}) {
  const names = new Map(view.staff.map((item) => [item.id, item.name]));
  const blocked = view.blockers.length > 0;
  const open = rows.filter((row) => row.status === "open");
  const invalid = open.some((row) => row.externalTakenMinutes === null);
  return (
    <>
      {blocked && (
        <details className="rounded-lg border bg-card text-sm" open={view.blockers.length <= 5}>
          <summary className="min-h-11 cursor-pointer px-4 py-3 font-semibold">
            Todavía no se puede cerrar: {view.blockers.length}{" "}
            {view.blockers.length === 1 ? "motivo" : "motivos"}
          </summary>
          <ul className="divide-y border-t">
            {view.blockers.map((blocker, index) => (
              <li key={index} className="flex flex-wrap items-center gap-x-3 px-4 py-1.5">
                <span className="min-w-0 flex-1 py-1.5">
                  {describeBlocker(blocker, (id) => names.get(id) ?? "Agente sin ficha")}
                </span>
                {"date" in blocker && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-11"
                    disabled={busy}
                    onClick={() => onOpenDate(blocker.date)}
                  >
                    Abrir el {formatDay(blocker.date)}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-sm text-muted-foreground">
          No hay horas confirmadas en este mes.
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
                  Generado
                </th>
                <th scope="col" className="p-2 text-right">
                  Tomadas fuera de la app (h)
                </th>
                <th scope="col" className="whitespace-nowrap p-2 text-right">
                  Neto
                </th>
                <th scope="col" className="whitespace-nowrap p-2 text-right">
                  Saldo
                </th>
                <th scope="col" className="p-2 text-left">
                  Estado
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.staffId}>
                  <th scope="row" className="min-w-40 p-2 text-left font-medium">
                    {row.name}
                    {row.compensatoryDates.length > 0 && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        Compensatorio en el parte sin solicitud en la app:{" "}
                        {row.compensatoryDates.map(formatDay).join(", ")}
                      </span>
                    )}
                    {failures[row.staffId] && row.status === "open" && (
                      <span role="alert" className="block text-xs font-normal text-destructive">
                        {failures[row.staffId]}
                      </span>
                    )}
                  </th>
                  {concepts.map(([key]) => (
                    <td
                      key={key}
                      className={`${cell} ${row.ledger[key] === 0 ? "text-muted-foreground" : ""}`}
                    >
                      {formatHistoryHours(row.ledger[key])}
                    </td>
                  ))}
                  <td className={cell}>
                    {formatHistoryHours(
                      row.period?.generatedMinutes ?? row.ledger.generatedMinutes,
                    )}
                  </td>
                  <td className={cell}>
                    {row.status === "open" && !blocked ? (
                      <Input
                        className="ml-auto min-h-11 w-20 text-right tabular-nums"
                        inputMode="decimal"
                        placeholder="0"
                        aria-label={`Horas tomadas fuera de la app por ${row.name}`}
                        aria-invalid={row.externalTakenMinutes === null}
                        value={taken[row.staffId] ?? ""}
                        disabled={busy}
                        onChange={(event) => onTaken(row.staffId, event.currentTarget.value)}
                      />
                    ) : (
                      formatHistoryHours(row.externalTakenMinutes ?? 0)
                    )}
                  </td>
                  <td className={`${cell} font-semibold`}>{signed(row.netMinutes)}</td>
                  <td
                    className={`${cell} ${(row.balanceMinutes ?? 0) < 0 ? "font-semibold text-destructive" : ""}`}
                  >
                    {row.balanceMinutes === null ? "–" : formatHistoryHours(row.balanceMinutes)}
                  </td>
                  <td className="whitespace-nowrap p-2">
                    {row.status === "closed" ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        disabled={busy}
                        aria-label={`Revertir el cierre de ${row.name}`}
                        onClick={() => onRevert(row)}
                      >
                        Registrado · Revertir
                      </Button>
                    ) : row.status === "recorded_elsewhere" ? (
                      "Cargado desde Compensatorios"
                    ) : (
                      "Sin registrar"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          {open.length > 0 && (
            <Button
              type="button"
              className="min-h-11"
              disabled={busy || blocked || invalid}
              onClick={() => onRegister(open)}
            >
              {busy
                ? "Registrando…"
                : `Registrar ${open.length} ${open.length === 1 ? "agente" : "agentes"}`}
            </Button>
          )}
          <p className="max-w-[70ch] text-sm text-muted-foreground">
            {open.length === 0
              ? "Para corregir un mes registrado, primero revertí el cierre del agente."
              : invalid
                ? "Revisá las horas cargadas: van en números, por ejemplo 24 o 12,5."
                : "El saldo de los agentes sin registrar es el que va a quedar después del cierre."}
          </p>
        </div>
      )}
    </>
  );
}
