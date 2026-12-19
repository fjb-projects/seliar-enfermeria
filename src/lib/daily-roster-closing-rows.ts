import { formatHistoryHours } from "./compensatory-history-view";
import { parseHoursText } from "./compensatory-period-import";
import { formatDay } from "./daily-roster-draft";
import type {
  RosterClosingAgent,
  RosterClosingBlocker,
  RosterClosingView,
} from "./daily-roster.server";

/** Same limit as the server: far above any month. */
const MAX_TAKEN_MINUTES = 100_000;

export type ClosingRow = RosterClosingAgent & {
  name: string;
  status: "open" | "closed" | "recorded_elsewhere";
  /** Null when the typed hours are not valid. */
  externalTakenMinutes: number | null;
  netMinutes: number | null;
  /** Balance once the month is registered; the current one if it already is. */
  balanceMinutes: number | null;
};

/** One row per agent, with the hours taken outside the app as typed (empty means none). */
export function closingRows(view: RosterClosingView, taken: Record<string, string>): ClosingRow[] {
  const staff = new Map(view.staff.map((item) => [item.id, item]));
  return view.agents
    .map((agent): ClosingRow => {
      const { name = "Agente sin ficha", balanceMinutes: current = 0 } =
        staff.get(agent.staffId) ?? {};
      if (agent.period) {
        const { origin, generatedMinutes, externalTakenMinutes } = agent.period;
        return {
          ...agent,
          name,
          status: origin === "daily_roster" ? "closed" : "recorded_elsewhere",
          externalTakenMinutes,
          netMinutes: generatedMinutes - externalTakenMinutes,
          balanceMinutes: current,
        };
      }
      const text = taken[agent.staffId]?.trim() ?? "";
      const parsed = text ? parseHoursText(text) : 0;
      const externalTakenMinutes = parsed !== null && parsed <= MAX_TAKEN_MINUTES ? parsed : null;
      const netMinutes =
        externalTakenMinutes === null ? null : agent.ledger.generatedMinutes - externalTakenMinutes;
      return {
        ...agent,
        name,
        status: "open",
        externalTakenMinutes,
        netMinutes,
        balanceMinutes: netMinutes === null ? null : current + netMinutes,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

export function describeBlocker(
  blocker: RosterClosingBlocker,
  name: (staffId: string) => string,
): string {
  switch (blocker.kind) {
    case "before_start":
      return "El cierre desde el parte diario empieza con enero de 2027. Este mes es solo de consulta.";
    case "month_running":
      return "El mes todavía no terminó. Los valores son provisorios.";
    case "unconfirmed":
      return `${formatDay(blocker.date)}: falta confirmar lo trabajado.`;
    case "pending_activity":
      return `${formatDay(blocker.date)}: falta completar un viaje o evento de ${name(blocker.staffId)}.`;
  }
}

export function closingConfirmation(rows: ClosingRow[], monthLabel: string): string {
  const negative = rows.filter((row) => row.balanceMinutes! < 0);
  return [
    `Se va a registrar ${monthLabel} de ${rows.length} ${rows.length === 1 ? "agente" : "agentes"} y se modifica su saldo.`,
    ...(negative.length
      ? [
          `Quedan con saldo negativo: ${negative
            .map((row) => `${row.name} (${formatHistoryHours(row.balanceMinutes!)})`)
            .join("; ")}.`,
        ]
      : []),
    "¿Continuar?",
  ].join("\n\n");
}
