import { Check, Copy, Download, Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lastDownload, useHrReport } from "@/components/useHrReport";
import {
  countDownloads,
  countNovelties,
  displayEventTime,
  displayHrDate,
  HR_REPORT_AREA,
  reportEmail,
  type HrReportEvent,
  type HrReportListItem,
  type HrReportView,
} from "@/lib/hr-novelties";
import type { HrWorkspace } from "@/lib/hr-novelties.functions";
import { cn } from "@/lib/utils";

const statusText = { pending: "Pendiente de envío", sent: "Enviado", missed: "No enviado" };
const eventText = {
  downloaded: "Excel descargado",
  sent: "Marcado como enviado",
  reopened: "Envío deshecho",
};
const outline = "min-h-11 w-full bg-card";

export function HrReportBadges({
  status,
  downloads,
}: Pick<HrReportListItem, "status" | "downloads">) {
  const waiting = "border-transparent bg-warning-soft text-warning-foreground";
  return (
    <span className="flex flex-wrap gap-1.5">
      <Badge variant="secondary" className={cn(status !== "sent" && waiting)}>
        {statusText[status]}
      </Badge>
      <Badge variant="secondary" className={cn(!downloads && waiting)}>
        {countDownloads(downloads)}
      </Badge>
    </span>
  );
}

function Tracking({ events }: { events: readonly HrReportEvent[] }) {
  return (
    <section className="space-y-1">
      <h3 className="font-semibold">Seguimiento</h3>
      {events.length ? (
        <ul className="divide-y">
          {events.map(({ id, action, actorName, occurredAt }) => (
            <li key={id} className="flex flex-wrap justify-between gap-x-3 py-2">
              <span>
                {eventText[action]}
                <span className="block text-muted-foreground">{actorName}</span>
              </span>
              <span className="text-muted-foreground tabular-nums">
                {displayEventTime(occurredAt)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">Todavía no se descargó.</p>
      )}
    </section>
  );
}

/** The stored copy of a report. */
function ReportContent({ report }: { report: HrReportView }) {
  const { rows, responsible } = report.snapshot;
  return (
    <section className="space-y-1">
      <h3 className="font-semibold">
        {report.status === "sent" ? "Lo que se informó" : "Lo que tenía el Excel"}
      </h3>
      <ul className="divide-y">
        {rows.map((row) => (
          <li key={row.noveltyId} className="py-2">
            <span className="flex justify-between gap-3">
              <span className="font-semibold">{row.name}</span>
              <span className="text-muted-foreground tabular-nums">
                {displayHrDate(row.date, { short: true })}
              </span>
            </span>
            <span className="block">{row.article}</span>
            {row.observations && (
              <span className="block break-words text-muted-foreground">{row.observations}</span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">Responsable del área: {responsible}</p>
    </section>
  );
}

function Feedback({ error, notice }: { error: string; notice: string }) {
  return (
    <>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <p role="status" className={notice ? "rounded-md bg-secondary px-3 py-2" : "sr-only"}>
        {notice}
      </p>
    </>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="space-y-2">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </li>
  );
}

/** The report to send now: download, send from the official mailbox, confirm. */
export function HrReportPanel({
  workspace,
  responsible,
  onResponsible,
  onChanged,
}: {
  workspace: HrWorkspace;
  responsible: string;
  onResponsible: (value: string) => void;
  onChanged: () => Promise<void>;
}) {
  const actions = useHrReport(onChanged);
  const { report, reportDate, open } = workspace;
  const events = report?.events ?? [];
  const downloaded = lastDownload(report);
  const changed =
    workspace.changed || (!!downloaded && responsible.trim() !== report?.snapshot.responsible);
  const snapshot = report?.snapshot ?? { date: reportDate, area: HR_REPORT_AREA, rows: open };
  const email = reportEmail(snapshot);

  if (report?.status === "sent")
    return (
      <div className="space-y-4 text-sm">
        <Feedback {...actions} />
        <div className="space-y-2">
          <Button
            type="button"
            variant="outline"
            className={outline}
            disabled={actions.busy}
            onClick={() => void actions.download(reportDate, report.snapshot.responsible)}
          >
            <Download aria-hidden="true" /> Descargar de nuevo
          </Button>
          {workspace.reopenable === reportDate && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 w-full"
              disabled={actions.busy}
              onClick={() => void actions.reopen(reportDate)}
            >
              <Undo2 aria-hidden="true" /> Deshacer envío
            </Button>
          )}
        </div>
        <ReportContent report={report} />
        <Tracking events={events} />
      </div>
    );

  if (!open.length)
    return (
      <div className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          No hay novedades para informar. Cuando agregues una, aquí se prepara el Excel.
        </p>
        {events.length > 0 && <Tracking events={events} />}
      </div>
    );

  return (
    <div className="space-y-5 text-sm">
      <ol className="space-y-5">
        <Step title="1. Descarga la planilla">
          <label className="block space-y-1">
            <span>Responsable del área</span>
            <Input
              value={responsible}
              maxLength={120}
              className="min-h-11"
              onChange={(event) => onResponsible(event.currentTarget.value)}
            />
          </label>
          {downloaded && changed && (
            <p
              role="alert"
              className="rounded-md bg-warning-soft px-3 py-2 text-warning-foreground"
            >
              Cambió después de la última descarga. Descarga el Excel otra vez antes de enviarlo. Si
              ya lo enviaste, márcalo: lo nuevo pasa al próximo parte.
            </p>
          )}
          <Button
            type="button"
            variant={downloaded && !changed ? "outline" : "default"}
            className={cn("min-h-11 w-full", downloaded && !changed && "bg-card")}
            disabled={actions.busy}
            onClick={() => void actions.download(reportDate, responsible)}
          >
            <Download aria-hidden="true" />
            {downloaded ? "Descargar otra vez" : "Descargar Excel"}
          </Button>
        </Step>
        <Step title="2. Envíala desde el correo oficial">
          <p className="break-words text-muted-foreground">
            <span className="block font-medium text-foreground">{email.subject}</span>
            {email.body}
          </p>
          <Button
            type="button"
            variant="outline"
            className={outline}
            disabled={actions.busy}
            onClick={() => void actions.copy(snapshot)}
          >
            <Copy aria-hidden="true" /> Copiar asunto y texto
          </Button>
        </Step>
        <Step title="3. Confirma el envío">
          <Button
            type="button"
            variant={downloaded && !changed ? "default" : "outline"}
            className={cn("min-h-11 w-full", !(downloaded && !changed) && "bg-card")}
            disabled={actions.busy || !downloaded}
            onClick={() => report && void actions.send(report)}
          >
            <Check aria-hidden="true" /> Marcar como enviado
          </Button>
          {!downloaded && (
            <p className="text-muted-foreground">Se habilita después de descargar el Excel.</p>
          )}
        </Step>
      </ol>
      <Feedback {...actions} />
      <Tracking events={events} />
    </div>
  );
}

/** An earlier report, exactly as it was downloaded. */
export function HrReportDetail({
  report,
  onChanged,
}: {
  report: HrReportView;
  onChanged: () => Promise<void>;
}) {
  const actions = useHrReport(onChanged);
  return (
    <div className="space-y-5 text-sm">
      {report.status === "pending" && (
        <p className="rounded-md bg-warning-soft px-3 py-2 text-warning-foreground">
          Se descargó y no figura como enviado. Lo que no se informó pasa al próximo parte.
        </p>
      )}
      <ReportContent report={report} />
      <Feedback {...actions} />
      <div className="space-y-2">
        {report.status === "pending" && (
          <Button
            type="button"
            className="min-h-11 w-full"
            disabled={actions.busy}
            onClick={() => void actions.send(report)}
          >
            <Check aria-hidden="true" /> Marcar como enviado
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          className={outline}
          disabled={actions.busy}
          onClick={() => void actions.download(report.date, report.snapshot.responsible)}
        >
          <Download aria-hidden="true" /> Descargar de nuevo
        </Button>
      </div>
      <Tracking events={report.events} />
    </div>
  );
}
