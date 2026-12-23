import { ArrowLeftRight, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  decideAndNotifyAll,
  type DecisionEmailResult,
  type DecisionRecipient,
} from "@/lib/compensatory-decision-email-flow";
import { isValidEmail } from "@/lib/public-agents";
import {
  addShiftChangeRequestEmailToProfile,
  cancelShiftChangeRequest,
  decideShiftChangeRequest,
  getShiftChangeWorkspace,
  listShiftChangeNotifications,
  reviewAndSendShiftChangeNotification,
} from "@/lib/shift-change-coordination.functions";
import { displayShiftDate, shiftCoverageLabel } from "@/lib/shift-change-form";
import { CompensatoryNotificationPanel } from "./CompensatoryNotificationPanel";
import {
  COMPENSATORY_WORKSPACE_DOCK_RESERVE_CLASS,
  CompensatoryWorkspaceScope,
  CompensatoryWorkspaceTabPanel,
  CompensatoryWorkspaceTabs,
  type CompensatoryWorkspaceTab,
} from "./CompensatoryWorkspaceControls";

export type ShiftChangeWorkspaceData = Awaited<ReturnType<typeof getShiftChangeWorkspace>>;
type RequestRow = ShiftChangeWorkspaceData["requests"][number];
type NoticeDraft = { send: boolean; email: string };
type Notices = Record<DecisionRecipient["kind"], NoticeDraft>;

const ID_PREFIX = "shift-change-workspace";
const phases: Record<RequestRow["phase"], string> = {
  pending: "Pendiente de decisión",
  approved: "Aprobado",
  rejected: "Rechazado",
  cancelled: "Cancelado",
};
const agentLabels = { requester: "Quien solicita", counterpart: "Contraparte" } as const;
const noNotices: Notices = {
  requester: { send: false, email: "" },
  counterpart: { send: false, email: "" },
};
// Stable reference: the notification panel reloads whenever its api changes.
const notificationApi = {
  listCompensatoryNotifications: listShiftChangeNotifications,
  reviewAndSendCompensatoryNotification: reviewAndSendShiftChangeNotification,
};

const errorText = (cause: unknown) =>
  cause instanceof Error
    ? cause.message
    : "No se pudo completar la operación. Inténtalo nuevamente.";
const displayTime = (value: Date | string) =>
  new Date(value).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour12: false,
  });

function emailResultText(kind: DecisionRecipient["kind"], result: DecisionEmailResult) {
  const status = result.kind === "notification" ? result.status : result.kind;
  const outcome =
    status === "accepted" || status === "delivered"
      ? "correo enviado; esto no confirma su lectura"
      : status === "uncertain" || status === "sending"
        ? "resultado del correo incierto; no lo envíes de nuevo sin revisar su estado"
        : "el correo quedó pendiente; revisalo más abajo";
  return `${agentLabels[kind]}: ${outcome}.`;
}

export function ShiftChangeWorkspace({
  initialData,
  initialRequestId = null,
}: {
  initialData?: ShiftChangeWorkspaceData;
  initialRequestId?: string | null;
}) {
  const [data, setData] = useState(initialData);
  const [tab, setTab] = useState<CompensatoryWorkspaceTab>("pending");
  const [staffId, setStaffId] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initialData);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [requestId, setRequestId] = useState<string | null>(initialRequestId);
  const [busy, setBusy] = useState(false);
  const loadSequence = useRef(0);

  const refresh = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    try {
      const latest = await getShiftChangeWorkspace();
      if (sequence !== loadSequence.current) return false;
      setData(latest);
      setLoadError("");
      return true;
    } catch (cause) {
      if (sequence === loadSequence.current) setLoadError(errorText(cause));
      return false;
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => {
      loadSequence.current += 1;
    };
  }, [refresh]);

  const serviceDay = data?.serviceDay ?? "";
  const expired = (request: RequestRow) =>
    request.phase === "pending" && request.guardDate < serviceDay;
  const requests = (data?.requests ?? []).filter(
    (request) =>
      !staffId || request.requesterStaffId === staffId || request.counterpartStaffId === staffId,
  );
  const byDate = (a: RequestRow, b: RequestRow) => a.guardDate.localeCompare(b.guardDate);
  const pending = requests
    .filter((request) => request.phase === "pending" && !expired(request))
    .sort(byDate);
  const upcoming = requests
    .filter(
      (request) =>
        request.phase === "approved" &&
        (request.guardDate >= serviceDay || request.returnDate >= serviceDay),
    )
    .sort(byDate);
  const current = data?.requests.find((request) => request.id === requestId);
  const disabled = loading || busy || Boolean(loadError);

  function requestList(items: RequestRow[], empty: string) {
    if (!items.length) return <p className="py-6 text-sm text-muted-foreground">{empty}</p>;
    return (
      <ul className="divide-y rounded-lg border bg-card">
        {items.map((request) => {
          const canDecide = request.phase === "pending" && !expired(request);
          return (
            <li
              key={request.id}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-3"
            >
              <div className="min-w-0 space-y-1">
                <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
                  <span className="break-words">{request.requesterName}</span>
                  <ArrowLeftRight
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-label="cambia con"
                  />
                  <span className="break-words">{request.counterpartName}</span>
                </p>
                <p className="text-xs">
                  Guardia {displayShiftDate(request.guardDate)} · Devolución{" "}
                  {displayShiftDate(request.returnDate)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {expired(request) ? "Sin resolución · Fecha vencida" : phases[request.phase]} ·{" "}
                  {shiftCoverageLabel(request)}
                </p>
              </div>
              <Button
                type="button"
                variant={canDecide ? "default" : "outline"}
                className="min-h-11"
                disabled={disabled}
                onClick={() => {
                  setNotice("");
                  setRequestId(request.id);
                }}
              >
                {canDecide ? "Revisar" : "Ver detalle"}
              </Button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className={`min-w-0 space-y-3 ${COMPENSATORY_WORKSPACE_DOCK_RESERVE_CLASS}`}>
      <div className="flex min-w-0 items-center gap-2">
        <CompensatoryWorkspaceTabs
          value={tab}
          onValueChange={setTab}
          disabled={busy}
          idPrefix={ID_PREFIX}
          label="Vistas de cambios de guardia"
          scheduledLabel="Aprobados"
        />
        <div className="ml-auto min-w-0">
          <CompensatoryWorkspaceScope
            staffOptions={(data?.staff ?? []).map(({ id, name }) => ({ id, label: name }))}
            selectedStaffId={staffId}
            onSelectStaff={setStaffId}
            disabled={disabled}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-9 shrink-0 bg-card shadow-none max-[620px]:size-11"
          aria-label="Actualizar solicitudes"
          disabled={loading || busy}
          onClick={() => void refresh()}
        >
          <RefreshCw
            aria-hidden="true"
            className={`size-4 ${loading ? "motion-safe:animate-spin" : ""}`}
          />
        </Button>
      </div>
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          Actualizando solicitudes…
        </p>
      )}
      {loadError && (
        <p role="alert" className="text-sm text-destructive">
          {loadError} Usa Actualizar para reintentar.
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      <CompensatoryWorkspaceTabPanel value="pending" activeTab={tab} idPrefix={ID_PREFIX}>
        <h2 className="mb-2 text-lg font-medium">Pendientes de decisión ({pending.length})</h2>
        {data && requestList(pending, "No hay solicitudes pendientes de decisión.")}
      </CompensatoryWorkspaceTabPanel>
      <CompensatoryWorkspaceTabPanel value="scheduled" activeTab={tab} idPrefix={ID_PREFIX}>
        <h2 className="mb-2 text-lg font-medium">Cambios aprobados próximos</h2>
        {data && requestList(upcoming, "No hay cambios aprobados próximos.")}
        <p className="mt-2 text-xs text-muted-foreground">
          La aprobación no modifica el parte diario: el cambio se carga ahí por separado.
        </p>
      </CompensatoryWorkspaceTabPanel>
      <CompensatoryWorkspaceTabPanel value="history" activeTab={tab} idPrefix={ID_PREFIX}>
        <h2 className="mb-2 text-lg font-medium">Historial de solicitudes</h2>
        {data && requestList(requests, "No hay solicitudes registradas.")}
      </CompensatoryWorkspaceTabPanel>

      <Dialog
        open={Boolean(current)}
        onOpenChange={(next) => {
          if (!next && !busy) setRequestId(null);
        }}
      >
        <DialogContent
          className="max-h-[90svh] overflow-y-auto sm:max-w-xl"
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>Cambio de guardia</DialogTitle>
            <DialogDescription>
              {current &&
                (expired(current) ? "Sin resolución · Fecha vencida" : phases[current.phase])}
            </DialogDescription>
          </DialogHeader>
          {current && data && (
            <ShiftChangeRequestDetail
              key={current.id}
              request={current}
              data={data}
              busy={busy}
              setBusy={setBusy}
              refresh={refresh}
              onCancelled={() => {
                setRequestId(null);
                setNotice("Cambio cancelado y registrado en el historial.");
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function ShiftChangeRequestDetail({
  request,
  data,
  busy,
  setBusy,
  refresh,
  onCancelled,
}: {
  request: RequestRow;
  data: ShiftChangeWorkspaceData;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  refresh: () => Promise<boolean>;
  onCancelled: () => void;
}) {
  const requester = data.staff.find((person) => person.id === request.requesterStaffId);
  const counterpart = data.staff.find((person) => person.id === request.counterpartStaffId);
  const unverifiedEmail =
    requester?.email?.trim().toLowerCase() !== request.requesterEmail.toLowerCase();
  const canDecide = request.phase === "pending" && request.guardDate >= data.serviceDay;
  const canCancel = request.phase === "approved" && request.guardDate > data.serviceDay;
  const [decision, setDecision] = useState<"" | "approve" | "reject">("");
  const [reason, setReason] = useState("");
  // Whoever has a known address is notified unless Coordination opts out.
  const [notices, setNotices] = useState<Notices>(() =>
    canDecide
      ? {
          requester: { send: true, email: request.requesterEmail },
          counterpart: { send: Boolean(counterpart?.email), email: counterpart?.email ?? "" },
        }
      : noNotices,
  );
  const [reviewed, setReviewed] = useState(false);
  const [decided, setDecided] = useState(false);
  const [emailResults, setEmailResults] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [confirmingProfileEmail, setConfirmingProfileEmail] = useState(false);
  // A retry of the same intent must reuse its operation id, so nothing is applied twice.
  const operations = useRef(new Map<string, string>());
  const operationFor = (intent: string) => {
    const id = operations.current.get(intent) ?? crypto.randomUUID();
    operations.current.set(intent, id);
    return id;
  };

  const kinds = ["requester", "counterpart"] as const;
  const recipients = kinds.filter((kind) => notices[kind].send);
  const audits = data.audits.filter((audit) => audit.requestId === request.id);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || decided) return;
    const common = {
      requestId: request.id,
      expectedVersion: request.version,
      reason: reason.trim(),
    };
    if (!common.reason) return setError("Indica el fundamento de la operación.");
    if (canCancel)
      return void run(async () => {
        const clientOperationId = operationFor(`cancel:${JSON.stringify(common)}`);
        await cancelShiftChangeRequest({ data: { ...common, clientOperationId } });
        await refresh();
        onCancelled();
      });
    if (!decision) return setError("Selecciona una decisión.");
    if (recipients.some((kind) => !isValidEmail(notices[kind].email)))
      return setError("Revisá los correos: hay uno vacío o no válido. Podés desmarcar ese aviso.");
    if (recipients.length && !reviewed)
      return setError("Confirmá que revisaste los destinatarios.");
    void run(async () => {
      const payload = { ...common, decision };
      const clientOperationId = operationFor(`decide:${JSON.stringify(payload)}`);
      const results = await decideAndNotifyAll(
        {
          requestId: request.id,
          expectedVersion: request.version,
          recipients: recipients.map((kind) => ({
            kind,
            recipient: notices[kind].email.trim(),
            notificationOperationId: crypto.randomUUID(),
          })),
        },
        {
          decide: () => decideShiftChangeRequest({ data: { ...payload, clientOperationId } }),
          list: (id) => listShiftChangeNotifications({ data: { requestId: id } }),
          send: (input) => reviewAndSendShiftChangeNotification({ data: input }),
        },
      );
      setDecided(true);
      setEmailResults(results.map(({ kind, result }) => emailResultText(kind, result)));
      if (!(await refresh()))
        setError("La decisión quedó guardada, pero no se pudo actualizar la vista.");
    });
  }

  function addToProfile() {
    if (!requester) return;
    const expectedVersion = requester.version;
    void run(async () => {
      await addShiftChangeRequestEmailToProfile({
        data: {
          requestId: request.id,
          expectedVersion,
          reason:
            "Correo de contacto de cambio de guardia revisado por Coordinación; identidad no verificada.",
          clientOperationId: operationFor(`profile-email:${request.id}:${expectedVersion}`),
        },
      });
      setConfirmingProfileEmail(false);
      await refresh();
    });
  }

  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="text-muted-foreground">Quien solicita</dt>
          <dd className="break-words font-medium">{request.requesterName}</dd>
          <dd>{request.requesterMobile}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Contraparte</dt>
          <dd className="break-words font-medium">{request.counterpartName}</dd>
          <dd>{request.counterpartMobile}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Fecha de la guardia</dt>
          <dd>{displayShiftDate(request.guardDate)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Fecha de devolución</dt>
          <dd>{displayShiftDate(request.returnDate)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Cobertura</dt>
          <dd>{shiftCoverageLabel(request)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Presentada</dt>
          <dd>{displayTime(request.createdAt)}</dd>
        </div>
        {request.note && (
          <div className="col-span-2">
            <dt className="text-muted-foreground">Aclaración</dt>
            <dd className="whitespace-pre-wrap break-words">{request.note}</dd>
          </div>
        )}
        <div className="col-span-2">
          <dt className="text-muted-foreground">Correo de quien solicita</dt>
          <dd className="break-all">
            {request.requesterEmail}
            {unverifiedEmail && " · Escrito en la solicitud, sin verificar"}
            {unverifiedEmail && requester?.email && (
              <span className="block font-medium">
                No coincide con el correo de la ficha: {requester.email}
              </span>
            )}
          </dd>
          {requester && !requester.email && (
            <dd className="mt-2">
              {confirmingProfileEmail ? (
                <span className="flex flex-wrap items-center gap-2">
                  <span>¿Confirmás que corresponde al agente? Se guardará en su ficha.</span>
                  <Button type="button" disabled={busy} onClick={addToProfile}>
                    Confirmar y agregar
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setConfirmingProfileEmail(false)}
                  >
                    Volver
                  </Button>
                </span>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setConfirmingProfileEmail(true)}
                >
                  Agregar al perfil
                </Button>
              )}
            </dd>
          )}
        </div>
        <div className="col-span-2">
          <dt className="text-muted-foreground">Correo de la contraparte</dt>
          <dd className="break-all">{counterpart?.email?.trim() || "Sin correo registrado"}</dd>
        </div>
      </dl>

      {request.phase === "pending" && !canDecide && (
        <p>
          La fecha de la guardia pasó sin una resolución registrada. Se conserva como antecedente;
          no implica aprobación.
        </p>
      )}
      {audits.map((audit) => (
        <p key={audit.id} className="text-xs text-muted-foreground">
          {phases[audit.action]} · {displayTime(audit.occurredAt)} · {audit.actorName} ·{" "}
          {audit.reason}
        </p>
      ))}
      {decided && (
        <div role="status">
          <p className="font-medium">Decisión guardada.</p>
          {emailResults.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      )}
      {/* A cancelled change must not offer to send its earlier approval. */}
      {request.decisionAt && request.phase !== "cancelled" && (
        <CompensatoryNotificationPanel requestId={request.id} api={notificationApi} />
      )}

      {!decided && (canDecide || canCancel) && (
        <form onSubmit={submit} className="space-y-3 border-t pt-3">
          {canDecide && (
            <div className="space-y-1">
              <label htmlFor="shift-decision">Decisión</label>
              <select
                id="shift-decision"
                value={decision}
                required
                disabled={busy}
                className="min-h-11 w-full rounded-md border bg-background px-3"
                onChange={(event) =>
                  setDecision(event.currentTarget.value as "" | "approve" | "reject")
                }
              >
                <option value="">Seleccionar decisión</option>
                <option value="approve">Aprobar</option>
                <option value="reject">Rechazar</option>
              </select>
            </div>
          )}
          <div className="space-y-1">
            <label htmlFor="shift-reason">
              {canCancel ? "Fundamento de la cancelación" : "Fundamento"}
            </label>
            <Input
              id="shift-reason"
              value={reason}
              maxLength={1000}
              required
              disabled={busy}
              onChange={(event) => setReason(event.currentTarget.value)}
            />
          </div>
          {canCancel && (
            <p className="text-muted-foreground">
              Cancelar no envía correos: avisá a los dos agentes por otro medio.
            </p>
          )}
          {canDecide && (
            <fieldset className="space-y-2">
              <legend className="font-medium">Avisar la resolución por correo</legend>
              {kinds.map((kind) => (
                <div key={kind} className="space-y-1">
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={notices[kind].send}
                      disabled={busy}
                      onChange={(event) => {
                        const send = event.currentTarget.checked;
                        setNotices((now) => ({ ...now, [kind]: { ...now[kind], send } }));
                        setReviewed(false);
                      }}
                    />
                    {agentLabels[kind]}
                    {kind === "counterpart" && !counterpart?.email && (
                      <span className="text-muted-foreground">
                        (opcional, sin correo registrado)
                      </span>
                    )}
                  </label>
                  {notices[kind].send && (
                    <Input
                      type="email"
                      aria-label={`Correo de ${agentLabels[kind].toLowerCase()}`}
                      value={notices[kind].email}
                      maxLength={320}
                      disabled={busy}
                      onChange={(event) => {
                        const email = event.currentTarget.value;
                        setNotices((now) => ({ ...now, [kind]: { ...now[kind], email } }));
                        setReviewed(false);
                      }}
                    />
                  )}
                </div>
              ))}
              {recipients.length > 0 && (
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={reviewed}
                    disabled={busy}
                    onChange={(event) => setReviewed(event.currentTarget.checked)}
                  />
                  Confirmo que revisé los correos y corresponden a los agentes.
                </label>
              )}
              <p className="text-muted-foreground">
                La decisión se guarda primero; si el correo falla, no se pierde.
              </p>
            </fieldset>
          )}
          <Button type="submit" className="min-h-11 w-full" disabled={busy}>
            {busy
              ? "Confirmando…"
              : canCancel
                ? "Cancelar cambio aprobado"
                : recipients.length
                  ? "Confirmar decisión y enviar correo"
                  : "Confirmar decisión"}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
