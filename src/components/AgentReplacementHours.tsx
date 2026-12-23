import { useServerFn } from "@tanstack/react-start";
import { useRef, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { StaffView } from "@/lib/compensatory-bank.functions";
import { formatHistoryHours } from "@/lib/compensatory-history-view";
import { isReplacement } from "@/lib/compensatory-revista";
import { getOperationalDate } from "@/lib/efa-staffing-plan.date";
import {
  displayReplacementDate,
  parseReplacementHours,
  REPLACEMENT_HOURS_START,
  type ReplacementEntry,
  type ReplacementGuard,
} from "@/lib/replacement-hours";
import {
  addReplacementHours,
  voidReplacementHours,
  type ReplacementAgentView,
} from "@/lib/replacement-hours.functions";

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60) % 24).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const failure = (error: unknown) =>
  error instanceof Error && error.message
    ? error.message
    : "No se pudo guardar. Vuelve a intentarlo.";

function GuardList({ guards }: { guards: ReplacementGuard[] }) {
  return (
    <ul className="divide-y rounded-lg border bg-card">
      {guards.map((guard, index) => (
        <li key={index} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
          <span className="font-medium tabular-nums">{displayReplacementDate(guard.date)}</span>
          <span>{guard.unit}</span>
          <span className="text-muted-foreground tabular-nums">
            {clock(guard.startMinute)} a {clock(guard.endMinute)}
          </span>
          <span className="ml-auto tabular-nums">{formatHistoryHours(guard.minutes)}</span>
        </li>
      ))}
    </ul>
  );
}

function LoadForm({ staffId, onSaved }: { staffId: string; onSaved: () => void }) {
  const add = useServerFn(addReplacementHours);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // Kept while the data is the same, so retrying a load cannot save it twice.
  const operation = useRef<{ id: string; payload: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const text = (name: string) => String(values.get(name) ?? "").trim();
    const hours = parseReplacementHours(text("hours"));
    if (hours === null) return setError("Indica una cantidad de horas mayor que cero.");
    if (!text("detail")) return setError("Completa el detalle.");
    const kind = text("kind");
    const entry = {
      staffId,
      kind: kind === "causal" ? ("causal" as const) : ("adjustment" as const),
      date: text("date"),
      detail: text("detail"),
      minutes: kind === "subtract" ? -hours : hours,
    };
    const payload = JSON.stringify(entry);
    if (operation.current?.payload !== payload)
      operation.current = { id: crypto.randomUUID(), payload };
    setSaving(true);
    setError("");
    try {
      await add({ data: { clientOperationId: operation.current.id, ...entry } });
      operation.current = null;
      form.reset();
      onSaved();
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="rounded-lg border bg-card">
      <summary className="min-h-11 cursor-pointer px-3 py-3 font-semibold">Cargar horas</summary>
      <form onSubmit={submit} className="grid gap-3 px-3 pb-3 @2xl/main:grid-cols-3">
        <label className="space-y-1">
          <span className="font-medium">Tipo</span>
          <select
            name="kind"
            className="block min-h-11 w-full rounded-md border border-input bg-background px-3"
          >
            <option value="causal">Causal</option>
            <option value="add">Ajuste: sumar horas</option>
            <option value="subtract">Ajuste: restar horas</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="font-medium">Fecha</span>
          <Input
            type="date"
            name="date"
            required
            defaultValue={getOperationalDate(new Date())}
            className="min-h-11"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium">Cantidad de horas</span>
          <Input name="hours" inputMode="decimal" required className="min-h-11" />
        </label>
        <label className="space-y-1 @2xl/main:col-span-3">
          <span className="font-medium">Detalle</span>
          <Textarea
            name="detail"
            required
            maxLength={500}
            rows={2}
            placeholder="Causal, a quién cubre y por cuántos días"
          />
        </label>
        {error && (
          <p role="alert" className="text-destructive @2xl/main:col-span-3">
            {error}
          </p>
        )}
        <Button type="submit" disabled={saving} className="min-h-11 @2xl/main:justify-self-start">
          {saving ? "Guardando…" : "Guardar horas"}
        </Button>
      </form>
    </details>
  );
}

function EntryRow({ entry, onSaved }: { entry: ReplacementEntry; onSaved: () => void }) {
  const voidFn = useServerFn(voidReplacementHours);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason.trim()) return setError("Indica el motivo de la anulación.");
    setSaving(true);
    setError("");
    try {
      await voidFn({ data: { id: entry.id, reason } });
      setOpen(false);
      onSaved();
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="space-y-1 px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium tabular-nums">{displayReplacementDate(entry.date)}</span>
        <Badge variant="secondary">{entry.kind === "causal" ? "Causal" : "Ajuste"}</Badge>
        {entry.voidedAt && <Badge variant="destructive">Anulado</Badge>}
        <span className={`ml-auto tabular-nums ${entry.voidedAt ? "line-through" : ""}`}>
          {formatHistoryHours(entry.minutes, { signed: true })}
        </span>
      </div>
      <p className="whitespace-pre-wrap break-words">{entry.detail}</p>
      <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
        <span>
          Cargado por {entry.createdByName}
          {entry.voidedAt && ` · Anulado por ${entry.voidedByName}: ${entry.voidReason}`}
        </span>
        {!entry.voidedAt && !open && (
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => setOpen(true)}>
            Anular
          </Button>
        )}
      </div>
      {open && !entry.voidedAt && (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 basis-60 space-y-1">
            <span className="font-medium">Motivo de la anulación</span>
            <Input
              value={reason}
              maxLength={500}
              className="min-h-11"
              onChange={(event) => setReason(event.currentTarget.value)}
            />
          </label>
          <Button type="submit" variant="destructive" disabled={saving} className="min-h-11">
            {saving ? "Anulando…" : "Confirmar anulación"}
          </Button>
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => setOpen(false)}>
            Volver
          </Button>
          {error && (
            <p role="alert" className="basis-full text-destructive">
              {error}
            </p>
          )}
        </form>
      )}
    </li>
  );
}

/** Hours a reemplazante can cover: loaded causales minus confirmed guards. */
export function AgentReplacementHours({
  staff,
  data,
  onSaved,
}: {
  staff: Pick<StaffView, "id" | "employmentStatus">;
  /** null when the hours could not be loaded. */
  data: ReplacementAgentView | null;
  onSaved: () => void;
}) {
  if (!data)
    return (
      <p role="alert" className="text-sm text-destructive">
        No se pudieron cargar las horas de reemplazo. Vuelve a abrir la ficha para reintentar.
      </p>
    );
  const counted = data.guards.filter((guard) => guard.discounts);
  const earlier = data.guards.filter((guard) => !guard.discounts);
  const totals = [
    ["Saldo para cubrir", formatHistoryHours(data.balanceMinutes)],
    ["Horas cargadas", formatHistoryHours(data.loadedMinutes)],
    ["Horas trabajadas", formatHistoryHours(data.workedMinutes)],
    [
      "Última guardia",
      data.lastGuardDate ? displayReplacementDate(data.lastGuardDate) : "Sin guardias",
    ],
  ];
  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border bg-card p-3 @2xl/main:grid-cols-4">
        {totals.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-base font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground">
        Descuentan las guardias de partes diarios confirmados desde el{" "}
        {displayReplacementDate(REPLACEMENT_HOURS_START)}. Este saldo es independiente del
        compensatorio.
      </p>
      {isReplacement(staff.employmentStatus) && <LoadForm staffId={staff.id} onSaved={onSaved} />}
      <section className="space-y-2">
        <h3 className="text-base font-semibold">Causales y ajustes</h3>
        {data.entries.length ? (
          <ul className="divide-y rounded-lg border bg-card">
            {data.entries.map((entry) => (
              <EntryRow key={entry.id} entry={entry} onSaved={onSaved} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Todavía no hay horas cargadas.</p>
        )}
      </section>
      {data.planned.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-base font-semibold">Guardias previstas (no descuentan)</h3>
          <GuardList guards={data.planned} />
        </section>
      )}
      <section className="space-y-2">
        <h3 className="text-base font-semibold">Guardias trabajadas</h3>
        {counted.length ? (
          <GuardList guards={counted} />
        ) : (
          <p className="text-muted-foreground">Todavía no hay guardias que descuenten horas.</p>
        )}
      </section>
      {earlier.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">
            Guardias anteriores al {displayReplacementDate(REPLACEMENT_HOURS_START)} (no descuentan)
          </summary>
          <GuardList guards={earlier} />
        </details>
      )}
    </div>
  );
}
