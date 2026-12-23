import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  ClipboardCheck,
  Clock3,
  Mail,
  Phone,
  Send,
  UserRound,
} from "lucide-react";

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
import {
  listPublicCompensatoryAgents,
  submitPublicCompensatoryRequest,
} from "@/lib/compensatory-public.functions";
import {
  ensureClientOperationId,
  isPastCompensatoryDate,
  isWholeMinuteHours,
  operationIdAfterIntentChange,
  localDateString,
  permanentSubmissionRejectionMessage,
} from "@/lib/compensatory-public-client";
import {
  isMobileChoice,
  isValidDate,
  isValidEmail,
  uniqueAgent,
  type PublicAgentOption,
} from "@/lib/public-agents";

type Stage = "details" | "review" | "confirmed";
type RequestDraft = {
  staffId: string;
  requesterEmail: string;
  requesterMobile: string;
  compensatoryDate: string;
  hours: string;
};

const EMPTY_REQUEST: RequestDraft = {
  staffId: "",
  requesterEmail: "",
  requesterMobile: "",
  compensatoryDate: "",
  hours: "",
};

function isValidHours(value: string) {
  if (!/^\d+(?:[.,]\d+)?$/.test(value.trim())) return false;
  const hours = Number(value.trim().replace(",", "."));
  return Number.isFinite(hours) && hours > 0;
}

export function CompensatoryPublicForm() {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("details");
  const [request, setRequest] = useState<RequestDraft>(EMPTY_REQUEST);
  const [agents, setAgents] = useState<PublicAgentOption[] | null>(null);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [agentsError, setAgentsError] = useState<string | null>(null);
  const [attemptedReview, setAttemptedReview] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [permanentRejection, setPermanentRejection] = useState(false);
  const clientOperationId = useRef<string | null>(null);
  const fetchAgents = useServerFn(listPublicCompensatoryAgents);
  const submitRequest = useServerFn(submitPublicCompensatoryRequest);

  useEffect(() => {
    if (!open || agents !== null || loadingAgents || agentsError) return;
    setLoadingAgents(true);
    void fetchAgents()
      .then((result) => setAgents(result))
      .catch(() => setAgentsError("No se pudo cargar la lista de agentes. Intentá nuevamente."))
      .finally(() => setLoadingAgents(false));
  }, [open, agents, loadingAgents, agentsError]);

  const updateField = <Field extends keyof RequestDraft>(
    field: Field,
    value: RequestDraft[Field],
  ) => {
    if (request[field] === value) return;
    clientOperationId.current = operationIdAfterIntentChange(
      clientOperationId.current,
      request[field],
      value,
    );
    setSubmissionError(null);
    setPermanentRejection(false);
    setRequest((current) => {
      if (current[field] === value) return current;
      return { ...current, [field]: value };
    });
  };

  const selectedAgent = agents ? uniqueAgent(agents, request.staffId) : undefined;
  const emailValid = Boolean(selectedAgent?.hasProfileEmail) || isValidEmail(request.requesterEmail);
  const emailError = attemptedReview && !emailValid;
  const dateError =
    attemptedReview &&
    (!isValidDate(request.compensatoryDate) || isPastCompensatoryDate(request.compensatoryDate));
  const hoursError =
    attemptedReview && (!isValidHours(request.hours) || !isWholeMinuteHours(request.hours));
  const isValid = Boolean(
    selectedAgent &&
    emailValid &&
    isMobileChoice(request.requesterMobile) &&
    isValidDate(request.compensatoryDate) &&
    !isPastCompensatoryDate(request.compensatoryDate) &&
    isValidHours(request.hours) &&
    isWholeMinuteHours(request.hours),
  );

  const reviewRequest = () => {
    setAttemptedReview(true);
    if (permanentRejection) return;
    if (isValid) setStage("review");
  };

  const confirmRequest = async () => {
    if (!isValid || !selectedAgent) {
      setAttemptedReview(true);
      setSubmissionError("Revisá los datos requeridos antes de confirmar la solicitud.");
      setStage("details");
      return;
    }

    const operationId = ensureClientOperationId(clientOperationId.current);
    clientOperationId.current = operationId;
    setIsSubmitting(true);
    setSubmissionError(null);
    try {
      const result = await submitRequest({
        data: {
          clientOperationId: operationId,
          staffId: selectedAgent.id,
          requesterEmail: request.requesterEmail.trim(),
          requesterMobile: request.requesterMobile,
          compensatoryDate: request.compensatoryDate,
          hours: request.hours.trim(),
        },
      });
      if (result.state === "submitted") setStage("confirmed");
      else setSubmissionError("No se pudo registrar la solicitud. Intentá nuevamente.");
    } catch (error) {
      const permanentMessage = permanentSubmissionRejectionMessage(error);
      if (permanentMessage) {
        setSubmissionError(permanentMessage);
        setPermanentRejection(true);
        setAttemptedReview(true);
        setStage("details");
      } else {
        setSubmissionError(
          "No pudimos confirmar si la solicitud se registró. Tus datos siguen disponibles; podés reintentar sin crear otra solicitud.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const startAnother = () => {
    setRequest(EMPTY_REQUEST);
    setStage("details");
    setAttemptedReview(false);
    setSubmissionError(null);
    clientOperationId.current = null;
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) setOpen(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="mt-5 inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-base font-bold text-primary-foreground shadow-[0_4px_0_oklch(0.23_0.04_202)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:w-auto sm:min-w-64"
        >
          Iniciar solicitud
          <ClipboardCheck className="size-5" aria-hidden="true" />
        </button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[calc(100svh-1.5rem-env(safe-area-inset-bottom))] w-[calc(100%-1.5rem)] max-w-2xl gap-3 overflow-y-auto rounded-xl p-4 sm:p-5"
        onEscapeKeyDown={(event) => {
          if (isSubmitting) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (isSubmitting) event.preventDefault();
        }}
      >
        {stage === "confirmed" ? (
          <PublicRequestConfirmation onStartAnother={startAnother} />
        ) : (
          <>
            <DialogHeader className="pr-8 text-left">
              <DialogTitle>Solicitud de compensatorio</DialogTitle>
              <DialogDescription>
                {stage === "details"
                  ? "Completá los datos para que Coordinación evalúe el pedido."
                  : "Revisá los datos antes de registrar la solicitud."}
              </DialogDescription>
            </DialogHeader>

            <ol className="grid grid-cols-2 gap-2" aria-label="Progreso de la solicitud">
              {["Datos", "Revisión"].map((label, index) => (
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
                className="space-y-4"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  reviewRequest();
                }}
              >
                <fieldset disabled={isSubmitting} className="space-y-4">
                  <legend className="sr-only">Datos de la solicitud</legend>
                  <PublicAgentPicker
                    id="public-agent"
                    label="Agente"
                    agents={agents}
                    loading={loadingAgents}
                    loadError={agentsError}
                    onRetry={() => setAgentsError(null)}
                    selectedId={request.staffId}
                    onSelect={(id) => {
                      updateField("staffId", id);
                      if (id) updateField("requesterEmail", "");
                    }}
                    {...(attemptedReview && !selectedAgent
                      ? { error: "Elegí un agente con nombre único." }
                      : {})}
                    help="Se muestra el nombre oficial completo. Si hay nombres repetidos, Coordinación deberá ayudar a identificar el registro correcto."
                  />

                  <PublicEmailField
                    hasProfileEmail={Boolean(selectedAgent?.hasProfileEmail)}
                    value={request.requesterEmail}
                    onChange={(value) => updateField("requesterEmail", value)}
                  />
                  {emailError && (
                    <p className="-mt-3 text-xs font-semibold text-destructive">
                      Ingresá un correo electrónico válido.
                    </p>
                  )}

                  <PublicMobileSelect
                    id="public-requester-mobile"
                    label="Móvil"
                    value={request.requesterMobile}
                    onChange={(value) => updateField("requesterMobile", value)}
                    showError={attemptedReview}
                  />

                  <div className="grid gap-4 sm:grid-cols-2">
                    <PublicField
                      id="public-compensatory-date"
                      label="Fecha del compensatorio"
                      type="date"
                      min={localDateString(new Date())}
                      value={request.compensatoryDate}
                      onChange={(value) => updateField("compensatoryDate", value)}
                    />
                    {dateError && (
                      <p className="-mt-3 text-xs font-semibold text-destructive sm:col-span-2">
                        {!isValidDate(request.compensatoryDate)
                          ? "Ingresá una fecha válida."
                          : "Elegí hoy o una fecha posterior."}
                      </p>
                    )}
                    <PublicField
                      id="public-compensatory-hours"
                      label="Cantidad de horas"
                      inputMode="decimal"
                      value={request.hours}
                      onChange={(value) => updateField("hours", value)}
                      help="Podés usar decimales, por ejemplo: 2,5 horas."
                    />
                    {hoursError && (
                      <p className="-mt-3 text-xs font-semibold text-destructive sm:col-span-2">
                        {!isValidHours(request.hours)
                          ? "Ingresá una cantidad de horas positiva."
                          : "La cantidad debe equivaler a un número entero de minutos; por ejemplo, 0,5 horas."}
                      </p>
                    )}
                  </div>
                  <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs leading-5 text-muted-foreground">
                    No necesitás iniciar sesión. El nombre seleccionado vincula la solicitud al
                    agente registrado, pero no verifica la identidad de quien completa el
                    formulario.
                  </p>
                </fieldset>
                {submissionError && (
                  <p
                    className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm"
                    role="alert"
                  >
                    {submissionError}
                  </p>
                )}
                {attemptedReview && !isValid && !submissionError && (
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
              <section aria-labelledby="public-review-heading">
                <h3 id="public-review-heading" className="sr-only">
                  Revisión de la solicitud
                </h3>
                <dl className="divide-y divide-border rounded-lg border border-border bg-muted/35 px-3">
                  <PublicSummaryRow
                    label="Agente"
                    value={selectedAgent?.name ?? ""}
                    icon={<UserRound aria-hidden="true" />}
                  />
                  <PublicSummaryRow
                    label="Correo"
                    value={selectedAgent?.hasProfileEmail ? "Correo registrado en el perfil (oculto)" : request.requesterEmail}
                    icon={<Mail aria-hidden="true" />}
                  />
                  <PublicSummaryRow
                    label="Móvil"
                    value={request.requesterMobile}
                    icon={<Phone aria-hidden="true" />}
                  />
                  <PublicSummaryRow
                    label="Fecha"
                    value={request.compensatoryDate}
                    icon={<CalendarDays aria-hidden="true" />}
                  />
                  <PublicSummaryRow
                    label="Horas"
                    value={request.hours}
                    icon={<Clock3 aria-hidden="true" />}
                  />
                </dl>
                <p className="mt-3 text-xs leading-5 text-muted-foreground">
                  La solicitud quedará pendiente de revisión por Coordinación. No se enviará una
                  resolución hasta que Coordinación la verifique.
                </p>
                {submissionError && (
                  <p
                    className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm"
                    role="alert"
                  >
                    {submissionError}
                  </p>
                )}
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setStage("details");
                      setSubmissionError(null);
                    }}
                    className="min-h-11 rounded-lg border border-input bg-background px-4 text-sm font-bold text-foreground hover:bg-muted disabled:opacity-60"
                  >
                    Editar datos
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void confirmRequest()}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground disabled:cursor-wait disabled:opacity-70"
                  >
                    {isSubmitting ? "Registrando…" : "Confirmar solicitud"}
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
