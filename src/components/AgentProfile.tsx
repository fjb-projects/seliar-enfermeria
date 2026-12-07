import { Badge } from "@/components/ui/badge";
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
    ["Estado operativo", staff.operationalStatus],
    ["Rol operativo", staff.operationalRole],
  ];
}

export function AgentProfile({
  staff,
  requests,
  onSaved,
  actions,
  access,
}: {
  staff: StaffView;
  requests: readonly CompensatoryHistoryPanelRequest[];
  onSaved?: () => void | Promise<void>;
  actions?: React.ReactNode;
  access?: React.ReactNode;
}) {
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-semibold text-balance">{staff.name}</h2>
        <Badge variant={staff.isActive ? "outline" : "secondary"}>
          {staff.isActive ? "Activo" : "Inactivo"}
        </Badge>
        {actions && <div className="ml-auto flex flex-wrap gap-2">{actions}</div>}
      </header>

      <section aria-labelledby="agent-data-title" className="space-y-3">
        <h3 id="agent-data-title" className="text-lg font-semibold">
          Datos del agente
        </h3>
        <dl className="grid gap-x-6 gap-y-3 rounded-lg border bg-card p-4 sm:grid-cols-2 xl:grid-cols-3">
          {fields(staff).map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="break-words">
                {value || <span className="text-muted-foreground">Sin dato</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {access}

      <section aria-labelledby="agent-compensatory-title" className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h3 id="agent-compensatory-title" className="text-lg font-semibold">
            Compensatorios
          </h3>
          <p className="text-sm text-muted-foreground tabular-nums">
            Saldo disponible: {formatHistoryHours(staff.balanceMinutes)} · Referencia mensual:{" "}
            {formatHistoryHours(staff.monthlyLimitMinutes)}
          </p>
        </div>
        <CompensatoryHistoryPanel
          key={`${staff.id}:${staff.version}`}
          staff={staff}
          requests={requests}
          {...(onSaved ? { onSaved } : {})}
        />
      </section>
    </div>
  );
}
