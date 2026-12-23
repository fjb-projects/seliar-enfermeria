import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import type { AgentShiftChangeData } from "@/lib/agent-shift-changes";
import {
  displayShiftDate,
  displayShiftTime,
  shiftChangePhases,
  shiftChangeStatus,
  shiftCoverageLabel,
} from "@/lib/shift-change-form";

/** Read-only record of an agent's shift changes; decisions are made in the Coordination list. */
export function AgentShiftChanges({
  staffId,
  data,
}: {
  staffId: string;
  /** null when the changes could not be loaded. */
  data: AgentShiftChangeData | null;
}) {
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">
          Cambios de guardia{data && ` (${data.requests.length})`}
        </h3>
        <Button asChild variant="outline" className="min-h-11">
          <Link to="/coordinacion/cambios-guardia">Ir a la bandeja</Link>
        </Button>
      </div>
      {!data ? (
        <p role="alert" className="text-destructive">
          No se pudieron cargar los cambios de guardia. Vuelve a abrir la ficha para reintentar.
        </p>
      ) : !data.requests.length ? (
        <p className="py-4 text-muted-foreground">
          Este agente no tiene cambios de guardia registrados.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {data.requests.map((request) => {
            const isRequester = request.requesterStaffId === staffId;
            return (
              <li key={request.id} className="space-y-1 px-3 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="font-semibold break-words">
                    {isRequester
                      ? `Solicitó el cambio con ${request.counterpartName}`
                      : `Es contraparte de ${request.requesterName}`}
                  </p>
                  <p className="font-medium">{shiftChangeStatus(request, data.serviceDay)}</p>
                </div>
                <p>
                  Guardia {displayShiftDate(request.guardDate)} · Devolución{" "}
                  {displayShiftDate(request.returnDate)}
                </p>
                <p className="text-muted-foreground">
                  {request.requesterMobile} con {request.counterpartMobile} ·{" "}
                  {shiftCoverageLabel(request)} · Presentada {displayShiftTime(request.createdAt)}
                </p>
                {request.note && (
                  <p className="whitespace-pre-wrap break-words">Aclaración: {request.note}</p>
                )}
                {data.audits
                  .filter((audit) => audit.requestId === request.id)
                  .map((audit) => (
                    <p key={audit.id} className="break-words text-muted-foreground">
                      {shiftChangePhases[audit.action]} · {displayShiftTime(audit.occurredAt)} ·{" "}
                      {audit.actorName} · {audit.reason}
                    </p>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
