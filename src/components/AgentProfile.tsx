import { Badge } from "@/components/ui/badge";
import { DegreeBadge } from "@/components/DegreeBadge";
import { OperationalBadge } from "@/components/OperationalBadge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CompensatoryHistoryPanel,
  type CompensatoryHistoryPanelRequest,
} from "@/components/CompensatoryHistoryPanel";
import { formatHistoryHours } from "@/lib/compensatory-history-view";
import type { StaffView } from "@/lib/compensatory-bank.functions";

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
  shiftChanges,
  replacement,
  access,
}: {
  staff: StaffView;
  requests: readonly CompensatoryHistoryPanelRequest[];
  onSaved?: () => void | Promise<void>;
  back?: React.ReactNode;
  actions?: React.ReactNode;
  shiftChanges?: React.ReactNode;
  replacement?: React.ReactNode;
  access?: React.ReactNode;
}) {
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
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border bg-card p-3 text-sm @2xl/main:grid-cols-3 @4xl/main:grid-cols-5">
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

      <Tabs defaultValue="compensatory">
        <TabsList className="h-auto flex-wrap">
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
