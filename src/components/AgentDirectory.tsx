import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { DegreeBadge } from "@/components/DegreeBadge";
import { Input } from "@/components/ui/input";
import { formatHistoryHours } from "@/lib/compensatory-history-view";
import type { StaffView } from "@/lib/compensatory-bank.functions";

export type AgentStatusFilter = "all" | "active" | "inactive";

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

export function filterAgents(
  agents: readonly StaffView[],
  query: string,
  status: AgentStatusFilter,
) {
  const needle = normalize(query);
  return agents
    .filter((agent) => status === "all" || agent.isActive === (status === "active"))
    .filter(
      (agent) =>
        !needle ||
        [agent.name, agent.dni, agent.registrationNumber ?? ""].some((value) =>
          normalize(value).includes(needle),
        ),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

// Shared by the column header and every row so values line up on wide containers.
const columns =
  "@3xl/main:grid @3xl/main:grid-cols-[minmax(0,2fr)_6rem_6rem_minmax(0,1.5fr)_6rem_1rem] @3xl/main:items-center @3xl/main:gap-3";

export function AgentDirectory({
  agents,
  access = {},
  actions,
}: {
  agents: readonly StaffView[];
  /** Linked account state by agent id. */
  access?: Record<string, "active" | "disabled">;
  actions?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<AgentStatusFilter>("all");
  const visible = filterAgents(agents, query, status);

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
          className="min-h-11 min-w-0 flex-1 basis-full @xl/main:basis-0"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        <select
          aria-label="Filtrar agentes por estado"
          className="min-h-11 rounded-md border border-input bg-background px-3 text-sm"
          value={status}
          onChange={(event) => setStatus(event.currentTarget.value as AgentStatusFilter)}
        >
          <option value="all">Todos</option>
          <option value="active">Activos</option>
          <option value="inactive">Inactivos</option>
        </select>
        <div className="ml-auto">{actions}</div>
      </div>
      <p role="status" className="text-sm text-muted-foreground tabular-nums">
        {`${visible.length} de ${agents.length} agentes`}
      </p>
      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Ningún agente coincide con la búsqueda. Prueba con otro nombre o DNI.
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
            <span>Función y lugar</span>
            <span className="text-right">Saldo</span>
          </div>
          <ul className="divide-y">
            {visible.map((agent) => (
              <li key={agent.id}>
                <Link
                  to="/admin-usuarios/$agentId"
                  params={{ agentId: agent.id }}
                  className={`flex min-h-12 items-center gap-3 px-3 py-1.5 text-sm hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${columns}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                      {agent.name}
                      <DegreeBadge registrationNumber={agent.registrationNumber} />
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
                    <span className="block truncate text-muted-foreground @3xl/main:hidden">
                      {[`DNI ${agent.dni}`, agent.jobRole, agent.workplace]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="hidden tabular-nums @3xl/main:block">{agent.dni}</span>
                  <span className="hidden truncate tabular-nums @3xl/main:block">
                    {agent.registrationNumber ?? "—"}
                  </span>
                  <span className="hidden truncate text-muted-foreground @3xl/main:block">
                    {[agent.jobRole, agent.workplace].filter(Boolean).join(" · ") || "—"}
                  </span>
                  <span className="whitespace-nowrap text-right tabular-nums">
                    <span className="sr-only">Saldo compensatorio: </span>
                    {formatHistoryHours(agent.balanceMinutes)}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
