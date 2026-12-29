import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DegreeBadge } from "@/components/DegreeBadge";
import { OperationalBadge } from "@/components/OperationalBadge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CompensatoryHistoryPanel,
  type CompensatoryHistoryPanelRequest,
} from "@/components/CompensatoryHistoryPanel";
import { formatHistoryHours } from "@/lib/compensatory-history-view";
import type { StaffView } from "@/lib/compensatory-bank.functions";
import { cn } from "@/lib/utils";

function fields(staff: StaffView): [string, string | null | undefined][] {
  return [
    ["DNI", staff.dni],
    ["Correo electrónico", staff.email],
    ["Teléfono", staff.contactPhone],
    ["Matrícula", staff.registrationNumber],
    ["Situación de revista", staff.employmentStatus],
    ["Función", staff.jobRole],
    ["Región", staff.region],
    ["Lugar de trabajo", staff.workplace],
    ["Condición operativa", staff.operationalStatus],
    ["Rol operativo", staff.operationalRole],
  ];
}

// Panels stay mounted so history filters and half-filled forms survive switching tabs.
const panelClass = "mt-3 space-y-3 data-[state=inactive]:hidden";

export function AgentProfile({
  staff,
  requests,
  onSaved,
  back,
  actions,
  summary,
  novelties,
  shiftChanges,
  replacement,
  access,
}: {
  staff: StaffView;
  requests: readonly CompensatoryHistoryPanelRequest[];
  onSaved?: () => void | Promise<void>;
  back?: React.ReactNode;
  actions?: React.ReactNode;
  summary?: React.ReactNode;
  novelties?: React.ReactNode;
  shiftChanges?: React.ReactNode;
  replacement?: React.ReactNode;
  access?: React.ReactNode;
}) {
  const [showData, setShowData] = useState(false);
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        {back}
        <h2 className="min-w-0 text-xl font-semibold text-balance">{staff.name}</h2>
        <DegreeBadge registrationNumber={staff.registrationNumber} />
        <OperationalBadge status={staff.operationalStatus} />
        {!staff.isActive && <Badge variant="secondary">Inactivo</Badge>}
        {actions && <div className="ml-auto flex flex-wrap gap-2">{actions}</div>}
      </header>

      <section aria-label="Datos del agente">
        {/* On a phone the data is folded so the activity is the first thing on screen. */}
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 min-h-11 @2xl/main:hidden"
          aria-expanded={showData}
          aria-controls="agent-data"
          onClick={() => setShowData((shown) => !shown)}
        >
          {showData ? "Ocultar datos" : "Ver datos"}
          <ChevronDown
            aria-hidden="true"
            className={cn("transition-transform", showData && "rotate-180")}
          />
        </Button>
        <dl
          id="agent-data"
          className={cn(
            "grid-cols-2 gap-x-4 gap-y-2 rounded-lg border bg-card p-3 text-sm @2xl/main:grid @2xl/main:grid-cols-3 @4xl/main:grid-cols-5",
            showData ? "grid" : "hidden",
          )}
        >
          {fields(staff).map(([label, value]) => (
            <div
              key={label}
              className={
                label === "Correo electrónico"
                  ? "col-span-2 min-w-0 @2xl/main:col-span-1"
                  : "min-w-0"
              }
            >
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="break-words">
                {value || <span className="text-muted-foreground">Sin dato</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <Tabs defaultValue={summary ? "summary" : "compensatory"}>
        <TabsList className="h-auto flex-wrap">
          {summary && (
            <TabsTrigger value="summary" className="min-h-9">
              Resumen
            </TabsTrigger>
          )}
          {novelties && (
            <TabsTrigger value="novelties" className="min-h-9">
              Novedades
            </TabsTrigger>
          )}
          <TabsTrigger value="compensatory" className="min-h-9">
            Compensatorios
          </TabsTrigger>
          {replacement && (
            <TabsTrigger value="replacement" className="min-h-9">
              Reemplazos
            </TabsTrigger>
          )}
          {shiftChanges && (
            <TabsTrigger value="shift-changes" className="min-h-9">
              Cambios de guardia
            </TabsTrigger>
          )}
          {access && (
            <TabsTrigger value="access" className="min-h-9">
              Acceso
            </TabsTrigger>
          )}
        </TabsList>
        {summary && (
          <TabsContent value="summary" forceMount className={panelClass}>
            {summary}
          </TabsContent>
        )}
        {novelties && (
          <TabsContent value="novelties" forceMount className={panelClass}>
            {novelties}
          </TabsContent>
        )}
        <TabsContent value="compensatory" forceMount className={panelClass}>
          <p className="text-sm text-muted-foreground tabular-nums">
            Saldo disponible:{" "}
            <strong className="font-semibold text-foreground">
              {formatHistoryHours(staff.balanceMinutes)}
            </strong>{" "}
            · Referencia mensual: {formatHistoryHours(staff.monthlyLimitMinutes)}
          </p>
          <CompensatoryHistoryPanel
            key={`${staff.id}:${staff.version}`}
            staff={staff}
            requests={requests}
            {...(onSaved ? { onSaved } : {})}
          />
        </TabsContent>
        {replacement && (
          <TabsContent value="replacement" forceMount className={panelClass}>
            {replacement}
          </TabsContent>
        )}
        {shiftChanges && (
          <TabsContent value="shift-changes" forceMount className={panelClass}>
            {shiftChanges}
          </TabsContent>
        )}
        {access && (
          <TabsContent value="access" forceMount className={panelClass}>
            {access}
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
