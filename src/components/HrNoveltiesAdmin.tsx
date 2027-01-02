import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { hrDialogClass, HrNoveltyDialog, type HrAgent } from "@/components/HrNoveltyDialog";
import { HrReportBadges, HrReportDetail, HrReportPanel } from "@/components/HrReportPanel";
import { useHrReport } from "@/components/useHrReport";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  countNovelties,
  dayAndMonth,
  displayHrDate,
  longHrDate,
  noveltyLabel,
  noveltyPeriod,
  presentLabel,
  reportList,
  reportTitle,
  toReportRow,
  type HrNovelty,
  type HrReportListItem,
  type HrReportView,
} from "@/lib/hr-novelties";
import type { HrWorkspace } from "@/lib/hr-novelties.functions";
import { cn } from "@/lib/utils";

const rowButton =
  "w-full rounded-md px-2 py-3 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function NoveltyList({
  novelties,
  onEdit,
}: {
  novelties: readonly HrNovelty[];
  onEdit: (novelty: HrNovelty) => void;
}) {
  return (
    <>
      <ul className="-mx-2 divide-y @4xl/main:hidden">
        {novelties.map((novelty) => {
          const detail = [noveltyPeriod(novelty), novelty.note, presentLabel(novelty)]
            .filter(Boolean)
            .join(". ");
          return (
            <li key={novelty.id}>
              <button type="button" className={rowButton} onClick={() => onEdit(novelty)}>
                <span className="flex justify-between gap-3">
                  <span className="min-w-0 font-semibold">{novelty.staffName}</span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {displayHrDate(novelty.startDate, { short: true })}
                  </span>
                </span>
                <span className="block">{noveltyLabel(novelty)}</span>
                {detail && (
                  <span className="block break-words text-muted-foreground">{detail}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="hidden overflow-x-auto rounded-lg border bg-card @4xl/main:block">
        <table className="w-full text-left">
          <thead className="border-b">
            <tr>
              {["Apellido y nombre", "DNI", "Fecha", "Artículo", "Observaciones"].map((title) => (
                <th key={title} scope="col" className="px-3 py-3 font-semibold">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {novelties.map((novelty) => {
              const row = toReportRow(novelty);
              return (
                <tr key={novelty.id} className="align-top">
                  <th scope="row" className="p-1 font-normal">
                    <button
                      type="button"
                      title="Editar"
                      className="min-h-11 w-full rounded-md px-2 py-2 text-left font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => onEdit(novelty)}
                    >
                      {row.name}
                      {novelty.presentFrom && (
                        <span className="block font-normal text-muted-foreground">
                          {presentLabel(novelty)}
                        </span>
                      )}
                    </button>
                  </th>
                  <td className="px-3 py-3 tabular-nums">{row.dni}</td>
                  <td className="px-3 py-3 tabular-nums">{displayHrDate(row.date)}</td>
                  <td className="px-3 py-3">{row.article}</td>
                  <td className="px-3 py-3">{row.observations}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function ReportRow({ item, onOpen }: { item: HrReportListItem; onOpen: (() => void) | null }) {
  const day = longHrDate(item.date);
  const content = (
    <>
      <span className="min-w-0 flex-1 space-y-1">
        <span className="block font-semibold first-letter:uppercase">{day}</span>
        <span className="block text-muted-foreground">
          {countNovelties(item.count)}
          {item.informedIn &&
            `, ${item.count === 1 ? "pasó" : "pasaron"} al parte del ${dayAndMonth(item.informedIn)}`}
        </span>
        <HrReportBadges {...item} />
      </span>
      {onOpen && <ChevronRight aria-hidden="true" className="size-4 shrink-0" />}
    </>
  );
  return (
    <li>
      {onOpen ? (
        <button type="button" className={cn(rowButton, "flex items-center gap-3")} onClick={onOpen}>
          {content}
        </button>
      ) : (
        <div className="flex px-2 py-3">{content}</div>
      )}
    </li>
  );
}

/** A report that was downloaded on an earlier day and never confirmed. */
function UnconfirmedReport({
  report,
  onChanged,
}: {
  report: HrReportView;
  onChanged: () => Promise<void>;
}) {
  const { busy, error, send } = useHrReport(onChanged);
  return (
    <section className="space-y-2 rounded-lg bg-warning-soft p-3 text-warning-foreground">
      <p>
        <strong className="font-semibold">
          El parte del {dayAndMonth(report.date)} se descargó y no figura como enviado.
        </strong>{" "}
        Si no lo enviaste, no hagas nada: sus novedades siguen en la lista para informar.
      </p>
      {error && <p role="alert">{error}</p>}
      <Button
        type="button"
        variant="outline"
        className="min-h-11 bg-card text-foreground"
        disabled={busy}
        onClick={() => void send(report)}
      >
        Ya lo envié
      </Button>
    </section>
  );
}

type Opened = { kind: "novelty"; novelty?: HrNovelty } | { kind: "report"; date: string } | null;

export function HrNoveltiesAdmin({
  workspace,
  agents,
  onChanged,
  onMoreReports,
}: {
  workspace: HrWorkspace;
  agents: readonly HrAgent[];
  onChanged: () => Promise<void>;
  onMoreReports: () => void;
}) {
  const { reportDate, report, open, upcoming, reports } = workspace;
  const [opened, setOpened] = useState<Opened>(null);
  const [responsible, setResponsible] = useState(workspace.responsible);
  const sent = report?.status === "sent";
  const items = reportList(reportDate, open.length, reports, workspace.skipped);
  const current = items.find(({ date }) => date === reportDate);
  const unconfirmed = reports.find(({ date }) => date === workspace.unconfirmed);
  const shown =
    opened?.kind === "report" ? (reports.find(({ date }) => date === opened.date) ?? null) : null;
  const edit = (novelty: HrNovelty) => setOpened({ kind: "novelty", novelty });
  const add = () => setOpened({ kind: "novelty" });
  const badges = (
    <HrReportBadges status={sent ? "sent" : "pending"} downloads={current?.downloads ?? 0} />
  );
  const panel = (
    <HrReportPanel
      workspace={workspace}
      responsible={responsible}
      onResponsible={setResponsible}
      onChanged={onChanged}
    />
  );

  // The page background is a strong gradient on phones, so everything sits on one surface there.
  return (
    <Tabs
      defaultValue="open"
      className="space-y-4 text-sm max-md:rounded-xl max-md:bg-card max-md:p-3"
    >
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-xl font-semibold">Novedades para RRHH</h2>
        <TabsList className="h-auto w-full @2xl/main:w-auto">
          <TabsTrigger value="open" className="min-h-11 flex-1">
            Sin informar
          </TabsTrigger>
          <TabsTrigger value="reports" className="min-h-11 flex-1">
            Partes
          </TabsTrigger>
        </TabsList>
        <Button
          type="button"
          variant="outline"
          className="hidden min-h-11 bg-card @4xl/main:inline-flex"
          onClick={add}
        >
          <Plus aria-hidden="true" /> Agregar novedad
        </Button>
      </header>

      <TabsContent value="open" className="space-y-4">
        {unconfirmed && (
          <UnconfirmedReport key={unconfirmed.date} report={unconfirmed} onChanged={onChanged} />
        )}
        <div className="gap-8 space-y-4 @4xl/main:grid @4xl/main:grid-cols-[minmax(0,1fr)_20rem] @4xl/main:space-y-0">
          <div className="space-y-5">
            <section className="space-y-2 rounded-lg border bg-background p-3 @4xl/main:hidden">
              <h3 className="text-base font-semibold">{reportTitle(reportDate)}</h3>
              {badges}
            </section>
            {!sent && (
              <section className="space-y-2">
                <h3 className="text-base font-semibold">
                  {open.length ? `${countNovelties(open.length)} sin informar` : "Todo informado"}
                </h3>
                {open.length ? (
                  <NoveltyList novelties={open} onEdit={edit} />
                ) : (
                  <p className="text-muted-foreground">
                    Agrega aquí las licencias y artículos que tomaron los agentes. Se acumulan hasta
                    que envíes el parte.
                  </p>
                )}
              </section>
            )}
            {sent && !upcoming.length && (
              <p className="text-muted-foreground">
                El parte ya se envió. Lo que agregues ahora va en el próximo, que se prepara mañana.
              </p>
            )}
            {upcoming.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-base font-semibold">Para más adelante</h3>
                <p className="text-muted-foreground">
                  {sent
                    ? "El parte de ayer ya se envió. Estas novedades van en los siguientes, desde mañana."
                    : `Empiezan después del ${displayHrDate(reportDate, { short: true })} o se presentan más adelante.`}
                </p>
                <NoveltyList novelties={upcoming} onEdit={edit} />
              </section>
            )}
          </div>
          <aside
            aria-label={reportTitle(reportDate)}
            className="hidden space-y-3 rounded-lg border bg-card p-4 @4xl/main:block"
          >
            <h3 className="text-base font-semibold">{reportTitle(reportDate)}</h3>
            {badges}
            {panel}
          </aside>
        </div>
        <div className="sticky bottom-0 z-10 flex gap-2 rounded-lg border bg-card p-2 shadow-md max-md:bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] @4xl/main:hidden">
          <Button type="button" variant="outline" className="min-h-11 flex-1 bg-card" onClick={add}>
            <Plus aria-hidden="true" /> Agregar
          </Button>
          <Button
            type="button"
            className="min-h-11 flex-1"
            disabled={!open.length && !report}
            onClick={() => setOpened({ kind: "report", date: reportDate })}
          >
            {sent ? "Ver parte" : "Preparar parte"}
          </Button>
        </div>
      </TabsContent>

      <TabsContent value="reports" className="max-w-3xl space-y-3">
        {items.length ? (
          <ul className="-mx-2 divide-y">
            {items.map((item) => (
              <ReportRow
                key={item.date}
                item={item}
                onOpen={
                  item.report || item.date === reportDate
                    ? () => setOpened({ kind: "report", date: item.date })
                    : null
                }
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">
            Todavía no hay partes. El primero aparece cuando agregues una novedad.
          </p>
        )}
        {workspace.hasMoreReports && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 bg-card"
            onClick={onMoreReports}
          >
            Ver partes anteriores
          </Button>
        )}
      </TabsContent>

      {opened?.kind === "novelty" && (
        <HrNoveltyDialog
          key={opened.novelty?.id ?? "new"}
          agents={agents}
          {...(opened.novelty ? { novelty: opened.novelty } : {})}
          custom={workspace.motives}
          frequent={workspace.frequent}
          defaultDate={reportDate}
          onSaved={onChanged}
          onClose={() => setOpened(null)}
        />
      )}
      {opened?.kind === "report" && (
        <Dialog open onOpenChange={(next) => !next && setOpened(null)}>
          <DialogContent
            className={cn(hrDialogClass, "sm:max-w-lg")}
            // Focusing the first field would open the phone keyboard over the steps.
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus();
            }}
          >
            <DialogHeader className="space-y-2 pr-10 text-left">
              <DialogTitle className="leading-tight">{reportTitle(opened.date)}</DialogTitle>
              <DialogDescription className="sr-only">
                Contenido y seguimiento del parte.
              </DialogDescription>
              {opened.date === reportDate ? (
                badges
              ) : (
                <HrReportBadges {...items.find(({ date }) => date === opened.date)!} />
              )}
            </DialogHeader>
            {opened.date === reportDate
              ? panel
              : shown && <HrReportDetail report={shown} onChanged={onChanged} />}
          </DialogContent>
        </Dialog>
      )}
    </Tabs>
  );
}
