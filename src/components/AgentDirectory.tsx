import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AgentPhoneActions } from "@/components/AgentPhoneActions";
import { Badge } from "@/components/ui/badge";
import { DegreeBadge } from "@/components/DegreeBadge";
import { Input } from "@/components/ui/input";
import { OperationalBadge } from "@/components/OperationalBadge";
import { operationalCondition, type OperationalCondition } from "@/lib/agent-condition";
import { hasNursingDegree } from "@/lib/agent-registration";
import { contactPhone } from "@/lib/contact-phone";
import { formatHistoryHours } from "@/lib/compensatory-history-view";
import { isReplacement, revistaKey } from "@/lib/compensatory-revista";
import type { StaffView } from "@/lib/compensatory-bank.functions";
import { displayReplacementDate, type ReplacementSummary } from "@/lib/replacement-hours";

export type AgentFilters = {
  condition?: "all" | OperationalCondition;
  degree?: "all" | "degree" | "no-degree";
  /** Reemplazantes with E. are on the escalafón and are called first. */
  replacement?: "all" | "any" | "ranked" | "unranked";
};

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

const isRanked = (status: string | null | undefined) => revistaKey(status) === "reemplazante-cargo";

export function filterAgents(
  agents: readonly StaffView[],
  query: string,
  { condition = "all", degree = "all", replacement = "all" }: AgentFilters = {},
) {
  const needle = normalize(query);
  return agents
    .filter(
      (agent) => condition === "all" || operationalCondition(agent.operationalStatus) === condition,
    )
    .filter(
      (agent) =>
        degree === "all" || hasNursingDegree(agent.registrationNumber) === (degree === "degree"),
    )
    .filter(
      ({ employmentStatus }) =>
        replacement === "all" ||
        (isReplacement(employmentStatus) &&
          (replacement === "any" || isRanked(employmentStatus) === (replacement === "ranked"))),
    )
    .filter(
      (agent) =>
        !needle ||
        [agent.name, agent.dni, agent.registrationNumber ?? ""].some((value) =>
          normalize(value).includes(needle),
        ),
    )
    .sort(
      (a, b) =>
        (replacement === "all"
          ? 0
          : Number(isRanked(b.employmentStatus)) - Number(isRanked(a.employmentStatus))) ||
        a.name.localeCompare(b.name, "es"),
    );
}

const selectClass =
  "min-h-11 min-w-0 flex-1 basis-2/5 rounded-md border border-input bg-background px-3 text-sm @xl/main:flex-none @xl/main:basis-auto";

// Shared by the column header and every row so values line up on wide containers.
const columns =
  "@4xl/main:grid @4xl/main:grid-cols-[minmax(0,2fr)_5.5rem_5.5rem_13rem_minmax(0,1.3fr)_6rem_1rem] @4xl/main:items-center @4xl/main:gap-3";

export function AgentDirectory({
  agents,
  access = {},
  replacementHours = null,
  actions,
}: {
  agents: readonly StaffView[];
  /** Linked account state by agent id. */
  access?: Record<string, "active" | "disabled">;
  /** Hours by agent id; null when they could not be read. */
  replacementHours?: Record<string, ReplacementSummary> | null;
  actions?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Required<AgentFilters>>({
    condition: "all",
    degree: "all",
    replacement: "all",
  });
  const visible = filterAgents(agents, query, filters);
  const showsReplacements = filters.replacement !== "all";
  const replacementText = (agent: StaffView) => {
    const last = replacementHours?.[agent.id]?.lastGuardDate;
    return [
      agent.employmentStatus,
      replacementHours &&
        (last ? `Última guardia: ${displayReplacementDate(last)}` : "Sin guardias"),
    ]
      .filter(Boolean)
      .join(" · ");
  };

  if (!agents.length) {
    return (
      <div className="space-y-3">
        {actions}
        <p className="text-sm text-muted-foreground">Todavía no hay agentes registrados.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          aria-label="Buscar agente"
          placeholder="Buscar por nombre, DNI o matrícula"
          className="min-h-11 min-w-0 flex-1 basis-full @3xl/main:basis-0"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        <select
          aria-label="Filtrar por condición operativa"
          className={selectClass}
          value={filters.condition}
          onChange={(event) => {
            const condition = event.currentTarget.value as Required<AgentFilters>["condition"];
            setFilters((current) => ({ ...current, condition }));
          }}
        >
          <option value="all">Condición: todas</option>
          <option value="operative">Operativos</option>
          <option value="not-operative">No operativos</option>
        </select>
        <select
          aria-label="Filtrar por licenciatura"
          className={selectClass}
          value={filters.degree}
          onChange={(event) => {
            const degree = event.currentTarget.value as Required<AgentFilters>["degree"];
            setFilters((current) => ({ ...current, degree }));
          }}
        >
          <option value="all">Título: todos</option>
          <option value="degree">Licenciados</option>
          <option value="no-degree">Enfermeros</option>
        </select>
        <select
          aria-label="Filtrar por reemplazantes"
          className={selectClass}
          value={filters.replacement}
          onChange={(event) => {
            const replacement = event.currentTarget.value as Required<AgentFilters>["replacement"];
            setFilters((current) => ({ ...current, replacement }));
          }}
        >
          <option value="all">Reemplazantes: sin filtrar</option>
          <option value="any">Todos los reemplazantes</option>
          <option value="ranked">Reemplazantes con E.</option>
          <option value="unranked">Reemplazantes sin E.</option>
        </select>
        <div className="ml-auto">{actions}</div>
      </div>
      <p role="status" className="text-sm text-muted-foreground tabular-nums">
        {`${visible.length} de ${agents.length} agentes`}
      </p>
      {showsReplacements && !replacementHours && (
        <p role="alert" className="text-sm text-destructive">
          No se pudieron cargar las horas de reemplazo. Actualiza la página para reintentar.
        </p>
      )}
      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Ningún agente coincide con la búsqueda. Prueba con otra búsqueda o cambia los filtros.
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div
            aria-hidden="true"
            className={`hidden border-b bg-muted/40 px-3 py-1.5 text-xs font-medium text-muted-foreground ${columns}`}
          >
            <span>Agente</span>
            <span>DNI</span>
            <span>Matrícula</span>
            <span>Teléfono</span>
            <span>{showsReplacements ? "Situación y última guardia" : "Función y lugar"}</span>
            <span className="text-right">{showsReplacements ? "Para cubrir" : "Saldo"}</span>
          </div>
          <ul className="divide-y">
            {visible.map((agent) => {
              const phone = contactPhone(agent.contactPhone);
              return (
                <li
                  key={agent.id}
                  className={`relative flex min-h-12 gap-3 px-3 py-2 text-sm hover:bg-muted/50 @4xl/main:py-1.5 ${columns}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                      {/* The link covers the row; the phone actions sit above it. */}
                      <Link
                        to="/admin-usuarios/$agentId"
                        params={{ agentId: agent.id }}
                        className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
                      >
                        {agent.name}
                      </Link>
                      <DegreeBadge registrationNumber={agent.registrationNumber} />
                      <OperationalBadge status={agent.operationalStatus} />
                      {!agent.isActive && <Badge variant="secondary">Inactivo</Badge>}
                      {access[agent.id] === "active" && (
                        <Badge variant="outline" className="text-foreground">
                          Con acceso
                        </Badge>
                      )}
                      {access[agent.id] === "disabled" && (
                        <Badge variant="outline" className="text-foreground">
                          Acceso deshabilitado
                        </Badge>
                      )}
                    </span>
                    <span className="block truncate text-muted-foreground @4xl/main:hidden">
                      {showsReplacements
                        ? replacementText(agent)
                        : [`DNI ${agent.dni}`, agent.jobRole, agent.workplace]
                            .filter(Boolean)
                            .join(" · ")}
                    </span>
                    {phone && (
                      <span className="relative z-10 mt-1.5 block w-fit @4xl/main:hidden">
                        <AgentPhoneActions name={agent.name} phone={phone} />
                      </span>
                    )}
                  </span>
                  <span className="hidden tabular-nums @4xl/main:block">{agent.dni}</span>
                  <span className="hidden truncate tabular-nums @4xl/main:block">
                    {agent.registrationNumber ?? "—"}
                  </span>
                  <span className="relative z-10 hidden @4xl/main:block">
                    {phone ? <AgentPhoneActions name={agent.name} phone={phone} /> : "—"}
                  </span>
                  <span className="hidden truncate text-muted-foreground @4xl/main:block">
                    {(showsReplacements
                      ? replacementText(agent)
                      : [agent.jobRole, agent.workplace].filter(Boolean).join(" · ")) || "—"}
                  </span>
                  <span className="flex shrink-0 flex-col items-end justify-between gap-1 @4xl/main:contents">
                    <span className="whitespace-nowrap text-right tabular-nums">
                      <span className="sr-only">
                        {showsReplacements ? "Horas para cubrir: " : "Saldo compensatorio: "}
                      </span>
                      {!showsReplacements
                        ? formatHistoryHours(agent.balanceMinutes)
                        : replacementHours
                          ? formatHistoryHours(replacementHours[agent.id]?.balanceMinutes ?? 0)
                          : "—"}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex min-h-9 items-center rounded-md border bg-card px-3 font-medium text-primary @4xl/main:hidden"
                    >
                      Ver agente
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="hidden size-4 text-muted-foreground @4xl/main:block"
                  />
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
