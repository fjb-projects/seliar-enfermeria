import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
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

export function AgentDirectory({
  agents,
  access = {},
}: {
  agents: readonly StaffView[];
  /** Linked account state by agent id. */
  access?: Record<string, "active" | "disabled">;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<AgentStatusFilter>("all");
  const visible = filterAgents(agents, query, status);

  if (!agents.length) {
    return <p className="text-sm text-muted-foreground">Todavía no hay agentes registrados.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          aria-label="Buscar agente"
          placeholder="Buscar por nombre, DNI o matrícula"
          className="min-h-11 w-full sm:max-w-sm"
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
        <p role="status" className="text-sm text-muted-foreground tabular-nums">
          {`${visible.length} de ${agents.length} agentes`}
        </p>
      </div>
      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Ningún agente coincide con la búsqueda. Prueba con otro nombre o DNI.
        </p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border bg-card">
          {visible.map((agent) => (
            <li key={agent.id}>
              <Link
                to="/admin-usuarios/$agentId"
                params={{ agentId: agent.id }}
                className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-medium">
                    {agent.name}
                    {!agent.isActive && <Badge variant="secondary">Inactivo</Badge>}
                    {access[agent.id] === "active" && <Badge variant="outline">Con acceso</Badge>}
                    {access[agent.id] === "disabled" && (
                      <Badge variant="outline">Acceso deshabilitado</Badge>
                    )}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {[`DNI ${agent.dni}`, agent.jobRole, agent.workplace]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="text-right text-sm tabular-nums">
                  <span className="sr-only">Saldo compensatorio: </span>
                  {formatHistoryHours(agent.balanceMinutes)}
                </span>
                <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
