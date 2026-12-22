import { useServerFn } from "@tanstack/react-start";
import {
  CalendarDays,
  ClipboardCheck,
  Clock3,
  Mail,
  MessageSquareText,
  Send,
  UserRound,
  UsersRound,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  PublicAgentPicker,
  PublicEmailField,
  PublicField,
  PublicMobileSelect,
  PublicRequestConfirmation,
  PublicSummaryRow,
} from "@/components/PublicRequestFields";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { listPublicCompensatoryAgents } from "@/lib/compensatory-public.functions";
import {
  ensureClientOperationId,
  localDateString,
  operationIdAfterIntentChange,
} from "@/lib/compensatory-public-client";
import { uniqueAgent, type PublicAgentOption } from "@/lib/public-agents";
import {
  displayShiftDate,
  EMPTY_SHIFT_CHANGE,
  shiftChangeErrors,
  shiftChangeRejectionMessage,
  shiftCoverageLabel,
  type ShiftChangeDraft,
} from "@/lib/shift-change-form";
import { submitPublicShiftChangeRequest } from "@/lib/shift-change-public.functions";

type Stage = "details" | "review" | "confirmed";
const steps = ["Datos", "Revisión"];

function ErrorText({ children }: { children: string | undefined }) {
  return children ? (
    <p className="mt-1.5 text-xs font-semibold text-destructive">{children}</p>
  ) : null;
}

export function ShiftChangePublicForm() {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("details");
  const [draft, setDraft] = useState<ShiftChangeDraft>(EMPTY_SHIFT_CHANGE);
  const [agents, setAgents] = useState<PublicAgentOption[] | null>(null);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [agentsError, setAgentsError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const operationId = useRef<string | null>(null);
  const fetchAgents = useServerFn(listPublicCompensatoryAgents);
  const submitRequest = useServerFn(submitPublicShiftChangeRequest);

  useEffect(() => {
    if (!open || agents !== null || loadingAgents || agentsError) return;
    setLoadingAgents(true);
    void fetchAgents()
      .then((result) => setAgents(result))
      .catch(() => setAgentsError("No se pudo cargar la lista de agentes. Intentá nuevamente."))
      .finally(() => setLoadingAgents(false));
  }, [open, agents, loadingAgents, agentsError, fetchAgents]);

  const update = <Key extends keyof ShiftChangeDraft>(key: Key, value: ShiftChangeDraft[Key]) => {
    operationId.current = operationIdAfterIntentChange(operationId.current, draft[key], value);
    setSubmissionError(null);
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const requester = agents ? uniqueAgent(agents, draft.requesterStaffId) : undefined;
  const counterpart = agents ? uniqueAgent(agents, draft.counterpartStaffId) : undefined;
  const errors = shiftChangeErrors(draft, requester, counterpart);
  const valid = Object.keys(errors).length === 0;
  const shown = attempted ? errors : {};
  const picker = {
    agents,
    loading: loadingAgents,
    loadError: agentsError,
    onRetry: () => setAgentsError(null),
  };

  const confirm = async () => {
    if (!valid || submitting) return;
    const clientOperationId = ensureClientOperationId(operationId.current);
    operationId.current = clientOperationId;
    setSubmitting(true);
    setSubmissionError(null);
    try {
      await submitRequest({ data: { clientOperationId, ...draft } });
      setStage("confirmed");
    } catch (error) {
      const rejection = shiftChangeRejectionMessage(error);
      setSubmissionError(
        rejection ??
          "No pudimos confirmar si la solicitud se registró. Tus datos siguen disponibles; podés reintentar sin crear otra solicitud.",
      );
      if (rejection) setStage("details");
    } finally {
      setSubmitting(false);
    }
  };

  const startAnother = () => {
    setDraft(EMPTY_SHIFT_CHANGE);
    setStage("details");
    setAttempted(false);
    setSubmissionError(null);
    operationId.current = null;
  };

  const errorNotice = submissionError && (
    <p
      className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm"
      role="alert"
    >
      {submissionError}
    </p>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="mt-5 inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-base font-bold text-primary-foreground shadow-[0_4px_0_oklch(0.23_0.04_202)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transform-none sm:w-auto sm:min-w-64"
        >
          Iniciar solicitud
          <ClipboardCheck className="size-5" aria-hidden="true" />
        </button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[calc(100svh-1.5rem-env(safe-area-inset-bottom))] w-[calc(100%-1.5rem)] max-w-2xl gap-3 overflow-y-auto rounded-xl p-4 sm:p-5"
        onEscapeKeyDown={(event) => {
          if (submitting) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (submitting) event.preventDefault();
        }}
      >
        {stage === "confirmed" ? (
          <PublicRequestConfirmation onStartAnother={startAnother}>
            <p>
              Si tu contraparte tiene un correo registrado, Coordinación también podrá avisarle.
            </p>
          </PublicRequestConfirmation>
        ) : (
          <>
            <DialogHeader className="pr-8 text-left">
              <DialogTitle>Cambio de guardia</DialogTitle>
              <DialogDescription>
                {stage === "details"
                  ? "Completá los datos del cambio acordado para que Coordinación lo evalúe."
                  : "Revisá los datos antes de registrar la solicitud."}
              </DialogDescription>
            </DialogHeader>
            <ol className="grid grid-cols-2 gap-2" aria-label="Progreso de la solicitud">
              {steps.map((label, index) => (
                <li
                  key={label}
                  aria-current={stage === (index === 0 ? "details" : "review") ? "step" : undefined}
                >
                  <div
                    className={`h-1 rounded-full ${stage === "review" || index === 0 ? "bg-[var(--brand-orange)]" : "bg-border"}`}
                    aria-hidden="true"
                  />
                  <span className="mt-1 block text-xs font-bold text-muted-foreground">
                    {label}
                  </span>
                </li>
              ))}
            </ol>

            {stage === "details" ? (
              <form
                className="space-y-5"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  setAttempted(true);
                  if (valid) setStage("review");
                }}
              >
                <fieldset className="grid grid-cols-2 gap-2">
                  <legend className="mb-1.5 text-xs font-bold uppercase tracking-[0.06em]">
                    Cobertura
                  </legend>
                  {(
                    [
                      ["complete", "Completa", "Toda la guardia"],
                      ["partial", "Parcial", "Una franja horaria"],
                    ] as const
                  ).map(([value, label, detail]) => (
                    <label
                      key={value}
                      className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-ring ${draft.coverage === value ? "border-primary bg-secondary/55" : "border-input"}`}
                    >
                      <input
                        type="radio"
                        name="shift-change-coverage"
                        value={value}
                        checked={draft.coverage === value}
                        onChange={() => update("coverage", value)}
                        className="mt-1 accent-primary"
                      />
                      <span>
                        <span className="block font-bold">{label}</span>
                        <span className="block text-xs text-muted-foreground">{detail}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>

                {draft.coverage === "partial" && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <PublicField
                        id="shift-partial-start"
                        label="Desde"
                        type="time"
                        value={draft.partialStart}
                        onChange={(value) => update("partialStart", value)}
                      />
                      <ErrorText>{shown.partialStart}</ErrorText>
                    </div>
                    <div>
                      <PublicField
                        id="shift-partial-end"
                        label="Hasta"
                        type="time"
                        value={draft.partialEnd}
                        onChange={(value) => update("partialEnd", value)}
                      />
                      <ErrorText>{shown.partialEnd}</ErrorText>
                    </div>
                  </div>
                )}

                <fieldset className="space-y-4">
                  <legend className="font-display text-base font-bold">Quien solicita</legend>
                  <PublicAgentPicker
                    {...picker}
                    id="shift-requester"
                    label="Agente que solicita"
                    selectedId={draft.requesterStaffId}
                    excludedId={draft.counterpartStaffId}
                    onSelect={(id) => {
                      update("requesterStaffId", id);
                      if (id) update("requesterEmail", "");
                    }}
                    {...(shown.requesterStaffId ? { error: shown.requesterStaffId } : {})}
                  />
                  {requester && (
                    <div>
                      <PublicEmailField
                        hasProfileEmail={requester.hasProfileEmail}
                        value={draft.requesterEmail}
                        onChange={(value) => update("requesterEmail", value)}
                      />
                      <ErrorText>{shown.requesterEmail}</ErrorText>
                    </div>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <PublicMobileSelect
                      id="shift-requester-mobile"
                      label="Móvil"
                      value={draft.requesterMobile}
                      onChange={(value) => update("requesterMobile", value)}
                      showError={attempted}
                    />
                    <div>
                      <PublicField
                        id="shift-guard-date"
                        label="Fecha de la guardia"
                        type="date"
                        min={localDateString(new Date())}
                        value={draft.guardDate}
                        onChange={(value) => update("guardDate", value)}
                      />
                      <ErrorText>{shown.guardDate}</ErrorText>
                    </div>
                  </div>
                </fieldset>

                <fieldset className="space-y-4 border-t border-border pt-3">
                  <legend className="float-left mb-3 w-full font-display text-base font-bold">
                    Con quien cambiás
                  </legend>
                  <div className="clear-both">
                    <PublicAgentPicker
                      {...picker}
                      id="shift-counterpart"
                      label="Contraparte"
                      selectedId={draft.counterpartStaffId}
                      excludedId={draft.requesterStaffId}
                      onSelect={(id) => update("counterpartStaffId", id)}
                      {...(shown.counterpartStaffId ? { error: shown.counterpartStaffId } : {})}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <PublicMobileSelect
                      id="shift-counterpart-mobile"
                      label="Móvil"
                      value={draft.counterpartMobile}
                      onChange={(value) => update("counterpartMobile", value)}
                      showError={attempted}
                    />
                    <div>
                      <PublicField
                        id="shift-return-date"
                        label="Fecha de devolución"
                        type="date"
                        value={draft.returnDate}
                        onChange={(value) => update("returnDate", value)}
                      />
                      <ErrorText>{shown.returnDate}</ErrorText>
                    </div>
                  </div>
                </fieldset>

                <div className="space-y-1.5">
                  <label
                    htmlFor="shift-note"
                    className="block text-xs font-bold uppercase tracking-[0.06em]"
                  >
                    Aclaración (opcional)
                  </label>
                  <textarea
                    id="shift-note"
                    rows={2}
                    maxLength={1000}
                    value={draft.note}
                    onChange={(event) => update("note", event.currentTarget.value)}
                    className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/35"
                  />
                </div>
                <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs leading-5 text-muted-foreground">
                  No necesitás iniciar sesión. Los nombres vinculan la solicitud a los agentes
                  registrados, pero no verifican la identidad de quien completa el formulario.
                </p>
                {errorNotice}
                {attempted && !valid && !submissionError && (
                  <p
                    className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm"
                    role="alert"
                  >
                    Completá los campos requeridos antes de revisar la solicitud.
                  </p>
                )}
                <button
                  type="submit"
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  Revisar solicitud <ClipboardCheck className="size-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <section aria-label="Revisión de la solicitud" className="space-y-3">
                <dl className="divide-y divide-border rounded-lg border border-border bg-muted/35 px-3">
                  <PublicSummaryRow
                    label="Cobertura"
                    value={shiftCoverageLabel(draft)}
                    icon={<Clock3 className="size-4" aria-hidden="true" />}
                  />
                  <PublicSummaryRow
                    label="Solicita"
                    value={`${requester?.name ?? ""} · ${draft.requesterMobile}`}
                    icon={<UserRound className="size-4" aria-hidden="true" />}
                  />
                  <PublicSummaryRow
                    label="Correo"
                    value={
                      requester?.hasProfileEmail
                        ? "Correo registrado en el perfil (oculto)"
                        : draft.requesterEmail
                    }
                    icon={<Mail className="size-4" aria-hidden="true" />}
                  />
                  <PublicSummaryRow
                    label="Guardia"
                    value={displayShiftDate(draft.guardDate)}
                    icon={<CalendarDays className="size-4" aria-hidden="true" />}
                  />
                  <PublicSummaryRow
                    label="Cambia con"
                    value={`${counterpart?.name ?? ""} · ${draft.counterpartMobile}`}
                    icon={<UsersRound className="size-4" aria-hidden="true" />}
                  />
                  <PublicSummaryRow
                    label="Devolución"
                    value={displayShiftDate(draft.returnDate)}
                    icon={<CalendarDays className="size-4" aria-hidden="true" />}
                  />
                  {draft.note.trim() && (
                    <PublicSummaryRow
                      label="Aclaración"
                      value={draft.note.trim()}
                      icon={<MessageSquareText className="size-4" aria-hidden="true" />}
                    />
                  )}
                </dl>
                <p className="text-xs leading-5 text-muted-foreground">
                  La solicitud quedará pendiente hasta que Coordinación la apruebe o rechace.
                </p>
                {errorNotice}
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setStage("details")}
                    className="min-h-11 rounded-lg border border-input bg-background px-4 text-sm font-bold text-foreground hover:bg-muted disabled:opacity-60"
                  >
                    Editar datos
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void confirm()}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground disabled:cursor-wait disabled:opacity-70"
                  >
                    {submitting ? "Registrando…" : "Confirmar solicitud"}
                    <Send className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </section>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
