import { Plus } from "lucide-react";
import { useState } from "react";
import { HrNoveltyDialog, type HrAgent } from "@/components/HrNoveltyDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  dayAndMonth,
  displayHrDate,
  noveltyPeriod,
  presentLabel,
  yearTotals,
  type StaffHrNovelty,
} from "@/lib/hr-novelties";
import type { StaffHrRecord } from "@/lib/hr-novelties.functions";
import { motiveReference } from "@/lib/hr-novelty-catalog";

const days = (count: number) => `${count} ${count === 1 ? "día" : "días"}`;

function HistoryRow({
  novelty,
  onChange,
}: {
  novelty: StaffHrNovelty;
  onChange: (step: "form" | "void") => void;
}) {
  const voided = novelty.voidReason !== null;
  return (
    <li className="space-y-1.5 py-3">
      <div className="flex justify-between gap-3">
        <p className={voided ? "font-semibold line-through" : "font-semibold"}>
          {novelty.motiveName}
        </p>
        <span className="shrink-0 text-muted-foreground tabular-nums">
          {displayHrDate(novelty.startDate)}
        </span>
      </div>
      <p className="break-words text-muted-foreground">
        {[
          motiveReference(novelty) ?? "Sin artículo",
          noveltyPeriod(novelty),
          novelty.note,
          !voided && !novelty.reportDate && presentLabel(novelty),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {voided ? (
          <Badge variant="destructive">Anulada</Badge>
        ) : novelty.reportDate ? (
          <Badge variant="secondary">
            Informado en el parte del {dayAndMonth(novelty.reportDate)}
          </Badge>
        ) : !novelty.inReport ? (
          <Badge variant="secondary">No va al parte</Badge>
        ) : (
          <Badge
            variant="secondary"
            className="border-transparent bg-warning-soft text-warning-foreground"
          >
            Sin informar
          </Badge>
        )}
        {!voided && (
          <Button
            type="button"
            variant="ghost"
            className="ml-auto min-h-11"
            onClick={() => onChange(novelty.reportDate ? "void" : "form")}
          >
            {novelty.reportDate ? "Anular" : "Editar"}
          </Button>
        )}
      </div>
      <p className="text-muted-foreground">
        Cargada por {novelty.createdByName}
        {voided && ` · Anulada por ${novelty.voidedByName}: ${novelty.voidReason}`}
      </p>
    </li>
  );
}

/** Absences of an agent: how many days this year and the whole history. */
export function AgentHrNovelties({
  agent,
  data,
  onSaved,
}: {
  agent: HrAgent;
  /** null when it could not be loaded. */
  data: StaffHrRecord | null;
  onSaved: () => Promise<void>;
}) {
  const [opened, setOpened] = useState<{
    step: "form" | "void";
    novelty?: StaffHrNovelty;
  } | null>(null);
  if (!data)
    return (
      <p role="alert" className="text-sm text-destructive">
        No se pudieron cargar las novedades. Vuelve a abrir la ficha para reintentar.
      </p>
    );
  const year = Number(data.reportDate.slice(0, 4));
  const totals = yearTotals(data.novelties, year);
  return (
    <div className="max-w-3xl space-y-5 text-sm">
      <Button type="button" className="min-h-11" onClick={() => setOpened({ step: "form" })}>
        <Plus aria-hidden="true" /> Agregar novedad
      </Button>
      {data.novelties.length ? (
        <>
          {totals.days > 0 && (
            <section className="space-y-2 rounded-lg border bg-card p-3">
              <h3 className="text-base font-semibold">
                {totals.days === 1 ? "1 día corrido" : `${totals.days} días corridos`} en {year}
              </h3>
              <dl className="space-y-1.5">
                {totals.motives.map(({ name, days: count }) => (
                  <div key={name} className="flex justify-between gap-3">
                    <dt>{name}</dt>
                    <dd className="shrink-0 font-semibold tabular-nums">{days(count)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <section className="rounded-lg border bg-card px-3 pt-3">
            <h3 className="text-base font-semibold">Historial</h3>
            <ul className="divide-y">
              {data.novelties.map((novelty) => (
                <HistoryRow
                  key={novelty.id}
                  novelty={novelty}
                  onChange={(step) => setOpened({ step, novelty })}
                />
              ))}
            </ul>
          </section>
        </>
      ) : (
        <p className="rounded-lg border bg-card p-3 text-muted-foreground">
          Este agente no tiene novedades cargadas. Las que agregues aquí también van al parte para
          RRHH, salvo que desmarques la casilla.
        </p>
      )}
      {opened && (
        <HrNoveltyDialog
          agents={[agent]}
          agentId={agent.id}
          history={data.novelties}
          {...(opened.novelty ? { novelty: opened.novelty } : {})}
          initialStep={opened.step}
          custom={data.motives}
          frequent={data.frequent}
          defaultDate={data.reportDate}
          onSaved={onSaved}
          onClose={() => setOpened(null)}
        />
      )}
    </div>
  );
}
