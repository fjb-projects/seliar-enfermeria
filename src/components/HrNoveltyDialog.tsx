import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Search } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { CompensatoryAgentInput } from "@/components/CompensatoryAgentInput";
import { HrMotivePicker } from "@/components/HrMotivePicker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  displayHrDate,
  failure,
  isValidRange,
  nearbyNovelties,
  toReportRow,
  type HrNovelty,
  type StaffHrNovelty,
} from "@/lib/hr-novelties";
import { saveHrNovelty, voidHrNovelty } from "@/lib/hr-novelties.functions";
import { findCatalogMotive, motiveReference, type HrMotive } from "@/lib/hr-novelty-catalog";
import { cn } from "@/lib/utils";

export type HrAgent = { id: string; name: string; dni: string };

/** Fills the screen on a phone and floats on wider ones. */
export const hrDialogClass =
  "flex h-svh max-w-none flex-col gap-4 overflow-y-auto p-4 sm:h-auto sm:max-h-[90vh] sm:max-w-xl sm:p-6";

function VoidForm({
  novelty,
  onVoided,
  onCancel,
}: {
  novelty: HrNovelty;
  onVoided: () => Promise<void>;
  onCancel: () => void;
}) {
  const voidFn = useServerFn(voidHrNovelty);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason.trim()) return setError("Indica por qué la anulas.");
    setSaving(true);
    setError("");
    try {
      await voidFn({ data: { id: novelty.id, version: novelty.version, reason } });
      await onVoided();
    } catch (cause) {
      setError(failure(cause));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 text-sm">
      <p>
        <strong className="font-semibold">{novelty.staffName}</strong>, {novelty.motiveName},{" "}
        {displayHrDate(novelty.startDate)}. Queda en el historial del agente como anulada.
      </p>
      <label className="block space-y-1">
        <span className="font-medium">Motivo de la anulación</span>
        <Input
          autoFocus
          value={reason}
          maxLength={300}
          className="min-h-11"
          onChange={(event) => setReason(event.currentTarget.value)}
        />
      </label>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="destructive" disabled={saving} className="min-h-11">
          {saving ? "Anulando…" : "Anular novedad"}
        </Button>
        <Button type="button" variant="ghost" className="min-h-11" onClick={onCancel}>
          Volver
        </Button>
      </div>
    </form>
  );
}

type Step = "form" | "motive" | "void";
const titles = { motive: "Elegir motivo", void: "Anular novedad" };

/** Loads or corrects a novelty. Mount it with a new key each time it opens. */
export function HrNoveltyDialog({
  agents,
  agentId,
  history = [],
  novelty,
  custom,
  frequent,
  defaultDate,
  initialStep = "form",
  onSaved,
  onClose,
}: {
  agents: readonly HrAgent[];
  /** Set when loading from an agent's own record. */
  agentId?: string;
  /** What that agent already has, to warn about loading it twice. */
  history?: readonly StaffHrNovelty[];
  novelty?: HrNovelty;
  custom: readonly HrMotive[];
  frequent: readonly string[];
  defaultDate: string;
  initialStep?: Step;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const save = useServerFn(saveHrNovelty);
  const [step, setStep] = useState<Step>(initialStep);
  const [motives, setMotives] = useState(custom);
  const [staffId, setStaffId] = useState(novelty?.staffId ?? agentId ?? "");
  const [motiveKey, setMotiveKey] = useState(novelty?.motiveKey ?? "");
  const [startDate, setStartDate] = useState(novelty?.startDate ?? defaultDate);
  const [several, setSeveral] = useState(!!novelty?.endDate);
  const [endDate, setEndDate] = useState(novelty?.endDate ?? "");
  const [note, setNote] = useState(novelty?.note ?? "");
  const [inReport, setInReport] = useState(novelty?.inReport ?? true);
  const [presentFrom, setPresentFrom] = useState(novelty?.presentFrom ?? "");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  // Kept while the data is the same, so retrying a load cannot save it twice.
  const operation = useRef<{ id: string; payload: string } | null>(null);

  // An agent that is no longer active can still have a novelty to correct.
  const options =
    novelty && !agents.some(({ id }) => id === novelty.staffId)
      ? [...agents, { id: novelty.staffId, name: novelty.staffName, dni: novelty.dni }]
      : agents;
  const agent = options.find(({ id }) => id === staffId);
  const findMotive = (key: string) =>
    findCatalogMotive(key) ?? motives.find((item) => item.key === key) ?? null;
  const motive = findMotive(motiveKey);
  const lastDay = several ? endDate || null : null;
  const nearby =
    motive && startDate && !saving
      ? nearbyNovelties(
          history,
          { motiveKey: motive.key, startDate, endDate: lastDay },
          novelty?.id ?? null,
        )
      : [];
  const preview =
    inReport && agent && motive && startDate
      ? toReportRow({
          id: "",
          staffName: agent.name,
          dni: agent.dni,
          motiveKey: motive.key,
          motiveName: motive.name,
          article: motive.article,
          clause: motive.clause,
          startDate,
          endDate: lastDay && isValidRange(startDate, lastDay) ? lastDay : null,
          note: note.trim() || null,
        })
      : null;

  function choose(next: HrMotive) {
    setMotiveKey(next.key);
    setStep("form");
    setError("");
  }

  async function submit(another: boolean) {
    setNotice("");
    if (!agent) return setError("Elige el agente de la lista.");
    if (!motive) return setError("Elige el motivo.");
    if (!startDate) return setError("Indica la fecha.");
    if (several && !lastDay) return setError("Indica el último día.");
    if (!isValidRange(startDate, lastDay))
      return setError("El último día tiene que ser posterior al primero.");
    const data = {
      edit: novelty ? { id: novelty.id, version: novelty.version } : null,
      staffId: agent.id,
      motiveKey: motive.key,
      startDate,
      endDate: lastDay,
      note: note.trim() || null,
      presentFrom: inReport ? presentFrom || null : null,
      inReport,
    };
    const payload = JSON.stringify(data);
    if (operation.current?.payload !== payload)
      operation.current = { id: crypto.randomUUID(), payload };
    setSaving(true);
    setError("");
    try {
      await save({ data: { clientOperationId: operation.current.id, ...data } });
      operation.current = null;
      await onSaved();
      if (!another) return onClose();
      setNotice(`Guardada: ${agent.name}, ${motive.name}.`);
      if (!agentId) setStaffId("");
      setMotiveKey("");
      setSeveral(false);
      setEndDate("");
      setNote("");
      setInReport(true);
      setPresentFrom("");
    } catch (cause) {
      setError(failure(cause));
    }
    setSaving(false);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent
        className={hrDialogClass}
        onOpenAutoFocus={(event) => {
          // Focusing the agent opens its list, which helps for a new one but hides one being edited.
          if (!novelty || initialStep !== "form") return;
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        // A tap outside must not throw away what was typed.
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader className="flex-row items-center gap-1 space-y-0 pr-10 text-left">
          {step !== "form" && initialStep === "form" && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-ml-2 size-11"
              aria-label="Volver a la novedad"
              onClick={() => setStep("form")}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
          )}
          <DialogTitle className="leading-tight">
            {step === "form" ? (novelty ? "Editar novedad" : "Nueva novedad") : titles[step]}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Datos que recibe RRHH en el parte diario.
          </DialogDescription>
        </DialogHeader>

        {step === "motive" && (
          <HrMotivePicker
            custom={motives}
            onSelect={choose}
            onCreated={(created) => {
              setMotives((current) => [
                ...current.filter(({ key }) => key !== created.key),
                created,
              ]);
              choose(created);
            }}
          />
        )}
        {step === "void" && novelty && (
          <VoidForm
            novelty={novelty}
            onVoided={async () => {
              await onSaved();
              onClose();
            }}
            onCancel={() => (initialStep === "void" ? onClose() : setStep("form"))}
          />
        )}
        {step === "form" && (
          <form
            className="flex flex-1 flex-col gap-4 text-sm"
            onSubmit={(event) => {
              event.preventDefault();
              void submit(false);
            }}
          >
            {notice && (
              <p role="status" className="rounded-md bg-secondary px-3 py-2">
                {notice}
              </p>
            )}
            {agentId && agent ? (
              <p>
                <span className="block font-semibold">{agent.name}</span>
                <span className="text-muted-foreground">DNI {agent.dni}</span>
              </p>
            ) : (
              <CompensatoryAgentInput
                key={notice}
                id="hr-novelty-agent"
                label="Agente"
                value={staffId}
                options={options.map(({ id, name, dni }) => ({
                  id,
                  label: `${name} · DNI ${dni}`,
                }))}
                onSelect={(id) => setStaffId(id ?? "")}
              />
            )}

            <div className="space-y-2">
              <span id="hr-novelty-motive" className="font-medium">
                Motivo
              </span>
              <button
                type="button"
                aria-describedby="hr-novelty-motive"
                className="flex min-h-11 w-full items-center gap-2 rounded-md border border-input bg-card px-3 py-2 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setStep("motive")}
              >
                <Search aria-hidden="true" className="size-4 shrink-0" />
                {motive ? (
                  <span className="min-w-0">
                    <span className="block font-semibold">{motive.name}</span>
                    <span className="block text-muted-foreground">
                      {motiveReference(motive) ?? "Sin artículo"}
                    </span>
                  </span>
                ) : (
                  "Buscar motivo o artículo"
                )}
              </button>
              {!motive && (
                <div
                  role="group"
                  aria-labelledby="hr-novelty-frequent"
                  className="flex flex-wrap gap-2"
                >
                  <p id="hr-novelty-frequent" className="w-full text-muted-foreground">
                    Los que más usas
                  </p>
                  {frequent.flatMap((key) => {
                    const item = findMotive(key);
                    return item
                      ? [
                          <Button
                            key={key}
                            type="button"
                            variant="secondary"
                            className="min-h-11 whitespace-normal text-left"
                            onClick={() => choose(item)}
                          >
                            {item.name}
                          </Button>,
                        ]
                      : [];
                  })}
                </div>
              )}
            </div>

            <fieldset className="space-y-2">
              <legend className="mb-2 font-medium">Fecha</legend>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                {[
                  { value: false, label: "Un día" },
                  { value: true, label: "Varios días" },
                ].map(({ value, label }) => (
                  <label
                    key={label}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center justify-center rounded-md font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                      several === value ? "bg-card shadow-sm" : "text-muted-foreground",
                    )}
                  >
                    <input
                      type="radio"
                      name="hr-novelty-length"
                      className="sr-only"
                      checked={several === value}
                      onChange={() => setSeveral(value)}
                    />
                    {label}
                  </label>
                ))}
              </div>
              <div className={cn("grid gap-3", several && "grid-cols-2")}>
                <label className="min-w-0 space-y-1">
                  <span className={several ? "font-medium" : "sr-only"}>
                    {several ? "Desde" : "Día"}
                  </span>
                  <Input
                    type="date"
                    value={startDate}
                    className="min-h-11"
                    onChange={(event) => setStartDate(event.currentTarget.value)}
                  />
                </label>
                {several && (
                  <label className="min-w-0 space-y-1">
                    <span className="font-medium">Hasta</span>
                    <Input
                      type="date"
                      value={endDate}
                      min={startDate}
                      className="min-h-11"
                      onChange={(event) => setEndDate(event.currentTarget.value)}
                    />
                  </label>
                )}
              </div>
            </fieldset>

            {nearby.length > 0 && (
              <div
                role="status"
                className="rounded-md bg-warning-soft px-3 py-2 text-warning-foreground"
              >
                {nearby.map((item) => (
                  <p key={item.id}>
                    Ya hay una novedad de {item.motiveName} de este agente el{" "}
                    {displayHrDate(item.startDate)}, cargada por {item.createdByName}.
                  </p>
                ))}
                <p>Si es la misma, no hace falta cargarla otra vez.</p>
              </div>
            )}

            <label className="block space-y-1">
              <span className="font-medium">Observaciones (opcional)</span>
              <Textarea
                value={note}
                maxLength={300}
                rows={2}
                onChange={(event) => setNote(event.currentTarget.value)}
              />
            </label>

            {agentId && (
              <div>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
                  <Checkbox
                    checked={inReport}
                    onCheckedChange={(checked) => setInReport(checked === true)}
                  />
                  Incluir en el parte para RRHH
                </label>
                {!inReport && (
                  <p className="text-muted-foreground">Queda solo en la ficha del agente.</p>
                )}
              </div>
            )}

            {inReport && (
              <div className="space-y-1">
                <label className="block space-y-1">
                  <span className="font-medium">Presentar desde (opcional)</span>
                  <Input
                    type="date"
                    value={presentFrom}
                    aria-describedby="hr-novelty-present-help"
                    className="min-h-11"
                    onChange={(event) => setPresentFrom(event.currentTarget.value)}
                  />
                </label>
                <p id="hr-novelty-present-help" className="text-muted-foreground">
                  Vacío va en el próximo parte. Con fecha, espera hasta ese día.
                </p>
              </div>
            )}

            {preview && (
              <section aria-label="Así lo verá RRHH" className="rounded-lg bg-muted px-3 py-2">
                <h3 className="font-medium">Así lo verá RRHH</h3>
                <p className="mt-1 break-words">
                  {preview.name} · {preview.dni} · {displayHrDate(preview.date)} · {preview.article}
                  {preview.observations && ` · ${preview.observations}`}
                </p>
              </section>
            )}
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            <div className="sticky -bottom-4 -mx-4 mt-auto flex gap-2 border-t bg-background p-4 sm:static sm:m-0 sm:border-0 sm:p-0">
              {novelty ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={saving}
                  className="min-h-11 text-destructive"
                  onClick={() => setStep("void")}
                >
                  Anular
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  className="min-h-11 flex-1 bg-card sm:flex-none"
                  onClick={() => void submit(true)}
                >
                  Guardar y otra
                </Button>
              )}
              <Button type="submit" disabled={saving} className="min-h-11 flex-1 sm:flex-none">
                {saving ? "Guardando…" : "Guardar"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
