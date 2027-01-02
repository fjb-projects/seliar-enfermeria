import { Link } from "@tanstack/react-router";
import { ChevronRight, SlidersHorizontal, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AgentPhoneActions } from "@/components/AgentPhoneActions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

const filterLabels = {
  condition: { operative: "Operativos", "not-operative": "No operativos" },
  degree: { degree: "Licenciados", "no-degree": "Enfermeros" },
  replacement: {
    any: "Todos los reemplazantes",
    ranked: "Reemplazantes con E.",
    unranked: "Reemplazantes sin E.",
  },
} as const;

const noFilters: Required<AgentFilters> = { condition: "all", degree: "all", replacement: "all" };

export function appliedFilters(filters: Required<AgentFilters>) {
  return (Object.keys(filterLabels) as (keyof AgentFilters)[]).flatMap((key) => {
    const label = (filterLabels[key] as Record<string, string>)[filters[key]];
    return label ? [{ key, label }] : [];
  });
}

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
  "min-h-11 min-w-0 rounded-md border border-input bg-background px-3 text-sm @xl/main:flex-none @xl/main:basis-auto";

// Shared by the column header and every row so values line up on wide containers.
const gridColumns = "@4xl/main:grid @4xl/main:items-center @4xl/main:gap-3";
const directoryColumns = `${gridColumns} @4xl/main:grid-cols-[minmax(0,2fr)_5.5rem_5.5rem_13rem_minmax(0,1.3fr)_8rem_1rem]`;
// The replacement hours need less room, which leaves it to the last guard.
const replacementColumns = `${gridColumns} @4xl/main:grid-cols-[minmax(0,2fr)_5.5rem_5.5rem_13rem_minmax(0,1.3fr)_6rem_1rem]`;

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
  const [filters, setFilters] = useState(noFilters);
  const [showFilters, setShowFilters] = useState(false);
  const applied = appliedFilters(filters);
  const visible = filterAgents(agents, query, filters);
  const showsReplacements = filters.replacement !== "all";
  const columns = showsReplacements ? replacementColumns : directoryColumns;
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
      {/* Narrow containers fold the filters behind a button; wide ones keep them in the row. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex basis-full gap-2 @xl/main:contents">
          <Input
            type="search"
            aria-label="Buscar agente"
            placeholder="Nombre, DNI o matrícula"
            className="min-h-11 min-w-0 flex-1 basis-0 bg-card @xl/main:basis-full @3xl/main:basis-0"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
          <Button
            type="button"
            variant="outline"
            aria-expanded={showFilters}
            aria-controls="agent-filters"
            className="min-h-11 bg-card shadow-none @xl/main:hidden"
            onClick={() => setShowFilters((open) => !open)}
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            Filtrar
            {applied.length > 0 && <Badge className="tabular-nums">{applied.length}</Badge>}
          </Button>
        </div>
        <div
          id="agent-filters"
          className={
            showFilters
              ? "grid basis-full gap-2 rounded-lg border bg-card p-2 @xl/main:contents"
              : "hidden @xl/main:contents"
          }
        >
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
              const replacement = event.currentTarget
                .value as Required<AgentFilters>["replacement"];
              setFilters((current) => ({ ...current, replacement }));
            }}
          >
            <option value="all">Reemplazantes: sin filtrar</option>
            <option value="any">Todos los reemplazantes</option>
            <option value="ranked">Reemplazantes con E.</option>
            <option value="unranked">Reemplazantes sin E.</option>
          </select>
          {applied.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 @xl/main:hidden"
              onClick={() => setFilters(noFilters)}
            >
              Limpiar filtros
            </Button>
          )}
        </div>
        {!showFilters && applied.length > 0 && (
          <ul
            aria-label="Filtros aplicados"
            className="flex basis-full flex-wrap gap-2 @xl/main:hidden"
          >
            {applied.map(({ key, label }) => (
              <li key={key}>
                <Button
                  type="button"
                  variant="secondary"
                  aria-label={`Quitar filtro ${label}`}
                  className="min-h-9"
                  onClick={() => setFilters((current) => ({ ...current, [key]: "all" }))}
                >
                  {label}
                  <X aria-hidden="true" className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <p
          role="status"
          className="flex-1 text-sm text-muted-foreground tabular-nums @xl/main:order-last @xl/main:basis-full"
        >
          {`${visible.length} de ${agents.length} agentes`}
        </p>
        <div className="ml-auto">{actions}</div>
      </div>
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
            <span className={showsReplacements ? "text-right" : undefined}>
              {showsReplacements ? "Para cubrir" : "Revista"}
            </span>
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
                    <span className="line-clamp-2 text-muted-foreground @4xl/main:hidden">
                      {showsReplacements
                        ? replacementText(agent)
                        : [
                            `DNI ${agent.dni}`,
                            agent.employmentStatus,
                            agent.jobRole,
                            agent.workplace,
                          ]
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
                  {showsReplacements ? (
                    <span className="shrink-0 whitespace-nowrap text-right tabular-nums">
                      <span className="sr-only">Horas para cubrir: </span>
                      {replacementHours
                        ? formatHistoryHours(replacementHours[agent.id]?.balanceMinutes ?? 0)
                        : "—"}
                      <span
                        aria-hidden="true"
                        className="block text-xs text-muted-foreground @4xl/main:hidden"
                      >
                        para cubrir
                      </span>
                    </span>
                  ) : (
                    <span className="hidden truncate @4xl/main:block">
                      {agent.employmentStatus || "—"}
                    </span>
                  )}
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 self-center text-muted-foreground"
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
