import { describePeriodDetail, parsePeriodDetail } from "./compensatory-period-import";

export type CompensatoryHistoryPeriod = {
  id: string;
  year: number;
  month: number | null;
  generatedMinutes: number | null;
  externalTakenMinutes: number | null;
  registeredTakenMinutes: number | null;
  netMinutes: number;
  effectiveDate: string;
  reason: string;
  actorName: string;
  createdAt: string;
  revision: number;
  status: "active" | "reversed";
  reversedAt: string | null;
  reversedByName: string | null;
  reversalReason: string | null;
};

export type CompensatoryHistoryLedgerEntry = {
  id: string;
  kind?: string;
  minutes: number;
  effectiveDate?: string;
  reason?: string;
  actorName?: string;
  createdAt?: string;
  balanceBeforeMinutes?: number;
  balanceAfterMinutes?: number;
  reversesEntryId?: string | null;
  compensatoryPeriodId?: string | null;
  periodEffect?: "record" | "reversal" | null;
};

export function canReverseCompensatoryHistoryMovement(
  entry: CompensatoryHistoryLedgerEntry,
  entries: readonly CompensatoryHistoryLedgerEntry[],
) {
  if (
    entry.compensatoryPeriodId ||
    entry.reversesEntryId ||
    !["opening", "credit", "debit"].includes(entry.kind ?? "")
  ) {
    return false;
  }
  return !entries.some((candidate) => candidate.reversesEntryId === entry.id);
}

export type CompensatoryHistoryRequest = {
  id: string;
  requesterName?: string;
  requesterMobile?: string;
  compensatoryDate?: string;
  submittedAt?: string;
  createdAt?: string | Date;
  hours?: string;
  requestedMinutes?: number | null;
  requestedDate?: string | null;
  phase?: string;
  decisionReason?: string | null;
  cancellationReason?: string | null;
};

export type CompensatoryHistoryRow = {
  id: string;
  kind: "period" | "movement" | "request";
  date: string;
  year: number;
  label: string;
  /** Short secondary line: request state, or who reversed a period and why. Never the reason. */
  summary: string;
  /** Raw reason as stored; an imported monthly breakdown is JSON (see CompensatoryReasonText). */
  reason: string;
  periodNetMinutes: number | null;
  balanceImpactMinutes: number | null;
  balanceAfterMinutes: number | null;
  reversed: boolean;
  actor: string;
  revision: number | null;
  sourceId: string;
};

const requestPhaseLabels: Record<string, string> = {
  unclassified: "Sin resolución registrada",
  pending: "Pendiente de decisión",
  approved: "Aprobada · consumo programado",
  rejected: "Rechazada",
  cancelled: "Cancelada",
  consumed: "Efectivizada",
};

export function isExpiredPendingRequest(
  request: { phase?: string | undefined; requestedDate?: string | null | undefined },
  serviceDay?: string,
) {
  return (
    request.phase === "pending" &&
    Boolean(
      request.requestedDate &&
      serviceDay &&
      /^\d{4}-\d{2}-\d{2}$/.test(request.requestedDate) &&
      /^\d{4}-\d{2}-\d{2}$/.test(serviceDay) &&
      request.requestedDate < serviceDay,
    )
  );
}

export function compensatoryRequestPhaseLabel(
  phase?: string,
  requestedDate?: string | null,
  serviceDay?: string,
) {
  if (isExpiredPendingRequest({ phase, requestedDate }, serviceDay))
    return "Sin resolución · Fecha vencida";
  return phase ? (requestPhaseLabels[phase] ?? "Estado no disponible") : "Estado no informado";
}

export function compensatoryRequestActionLabel(
  phase?: string,
  requestedDate?: string | null,
  serviceDay?: string,
) {
  if (isExpiredPendingRequest({ phase, requestedDate }, serviceDay)) return "Ver solicitud";
  return phase === "unclassified" || phase === "pending" ? "Revisar solicitud" : "Ver solicitud";
}

function yearOf(value: string | Date | undefined, fallback = new Date().getFullYear()) {
  const match = String(value ?? "").match(/\b(\d{4})\b/);
  return match ? Number(match[1]) : fallback;
}

function dateValue(value: string | Date | undefined) {
  if (!value) return "";
  return value instanceof Date ? value.toISOString() : value;
}

/** "2026-01-31" or an ISO timestamp -> "31/01/2026". */
export function formatHistoryDate(value: string | Date | null | undefined) {
  const match = dateValue(value ?? undefined).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "Sin fecha";
}

/** Minutes as hours: "8 h", "1 h 30 min", "45 min"; signed adds "+" to credits. */
export function formatHistoryHours(minutes: number, options: { signed?: boolean } = {}) {
  const sign = minutes < 0 ? "−" : options.signed && minutes > 0 ? "+" : "";
  const absolute = Math.abs(minutes);
  const hours = Math.floor(absolute / 60);
  const rest = absolute % 60;
  const text = hours ? `${hours} h${rest ? ` ${rest} min` : ""}` : rest ? `${rest} min` : "0 h";
  return `${sign}${text}`;
}

/** Sum of the balance effect of the given rows (rows without effect are ignored). */
export function historyImpactTotal(rows: readonly CompensatoryHistoryRow[]) {
  return rows.reduce((sum, row) => sum + (row.balanceImpactMinutes ?? 0), 0);
}

function lastBalance(entries: readonly CompensatoryHistoryLedgerEntry[]) {
  const known = entries.filter((entry) => entry.balanceAfterMinutes !== undefined);
  return known.length ? (known[known.length - 1]!.balanceAfterMinutes ?? null) : null;
}

function periodLabel(period: CompensatoryHistoryPeriod) {
  return period.month === null
    ? `Saldo anual ${period.year}`
    : `Período ${String(period.month).padStart(2, "0")}/${period.year}`;
}

export function buildCompensatoryHistoryRows({
  periods,
  entries,
  requests,
  serviceDay,
}: {
  periods: readonly CompensatoryHistoryPeriod[];
  entries: readonly CompensatoryHistoryLedgerEntry[];
  requests: readonly CompensatoryHistoryRequest[];
  serviceDay?: string | undefined;
}): CompensatoryHistoryRow[] {
  const reversedEntryIds = new Set(
    entries.map((entry) => entry.reversesEntryId).filter((id): id is string => Boolean(id)),
  );
  const periodsById = new Map(periods.map((period) => [period.id, period]));

  const periodRows = periods.map((period): CompensatoryHistoryRow => {
    const records = entries.filter(
      (entry) => entry.compensatoryPeriodId === period.id && entry.periodEffect !== "reversal",
    );
    const reversed = period.status === "reversed";
    const summary = reversed
      ? [
          `Revertido el ${formatHistoryDate(period.reversedAt)}`,
          period.reversedByName ? `por ${period.reversedByName}` : "",
        ]
          .filter(Boolean)
          .join(" ") + (period.reversalReason ? ` · ${period.reversalReason}` : "")
      : "";
    return {
      id: `period:${period.id}`,
      kind: "period",
      date: period.effectiveDate,
      year: period.year,
      label: periodLabel(period),
      summary,
      reason: period.reason,
      periodNetMinutes: period.netMinutes,
      balanceImpactMinutes: records.reduce((sum, entry) => sum + entry.minutes, 0),
      balanceAfterMinutes: lastBalance(records),
      reversed,
      actor: period.actorName,
      revision: period.revision,
      sourceId: period.id,
    };
  });

  const movementRows = entries
    .filter((entry) => !entry.compensatoryPeriodId || entry.periodEffect === "reversal")
    .map((entry): CompensatoryHistoryRow => {
      const date = entry.effectiveDate ?? dateValue(entry.createdAt);
      const period = entry.compensatoryPeriodId
        ? periodsById.get(entry.compensatoryPeriodId)
        : undefined;
      return {
        id: `movement:${entry.id}`,
        kind: "movement",
        date,
        year: yearOf(date),
        label: entry.compensatoryPeriodId
          ? `Reversión del ${period ? periodLabel(period).replace(/^Período/, "período") : "período"}`
          : entry.kind === "reversal"
            ? "Reversión de movimiento"
            : entry.kind === "request_consumption"
              ? "Consumo de solicitud"
              : "Ajuste de saldo",
        summary: "",
        reason: entry.reason ?? period?.reversalReason ?? "",
        periodNetMinutes: null,
        balanceImpactMinutes: entry.minutes,
        balanceAfterMinutes: entry.balanceAfterMinutes ?? null,
        reversed: reversedEntryIds.has(entry.id),
        actor: entry.actorName ?? "",
        revision: null,
        sourceId: entry.id,
      };
    });

  const requestRows = requests.map((request): CompensatoryHistoryRow => {
    const date =
      request.requestedDate ??
      request.compensatoryDate ??
      request.submittedAt ??
      dateValue(request.createdAt);
    const amount = request.requestedMinutes ?? null;
    const summary = [
      amount === null
        ? request.hours
          ? `Solicitado: ${request.hours} h`
          : ""
        : `Solicitado: ${formatHistoryHours(amount)}`,
      request.phase
        ? `Estado: ${compensatoryRequestPhaseLabel(request.phase, request.requestedDate, serviceDay)}`
        : "",
      request.decisionReason,
      request.cancellationReason,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      id: `request:${request.id}`,
      kind: "request",
      date,
      year: yearOf(date),
      label: "Solicitud",
      summary,
      reason: "",
      periodNetMinutes: null,
      balanceImpactMinutes: null,
      balanceAfterMinutes: null,
      reversed: false,
      actor: request.requesterName ?? "",
      revision: null,
      sourceId: request.id,
    };
  });

  return [...periodRows, ...movementRows, ...requestRows].sort(
    (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
  );
}

function csvCell(value: string | number | null) {
  let safe = String(value ?? "");
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(safe)) safe = `'${safe}`;
  return `"${safe.replace(/"/g, '""')}"`;
}

const auditFieldLabels: Record<string, string> = {
  dni: "DNI",
  name: "Nombre",
  email: "Email",
  isActive: "Estado",
  monthlyLimitMinutes: "Límite mensual",
  registrationNumber: "Legajo",
  employmentStatus: "Situación de revista",
  jobRole: "Función",
  region: "Región",
  contactPhone: "Teléfono",
};

function auditValue(field: string, value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (field === "isActive") return value ? "Activo" : "Inactivo";
  if (field === "monthlyLimitMinutes" && typeof value === "number")
    return formatHistoryHours(value);
  return String(value);
}

/** Fields that changed in a staff profile audit, as readable "before → after" pairs. */
export function describeStaffAuditChanges(
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
) {
  const fields = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after)])];
  return fields
    .filter(
      (field) => JSON.stringify(before?.[field] ?? null) !== JSON.stringify(after[field] ?? null),
    )
    .map((field) => ({
      label: auditFieldLabels[field] ?? field,
      before: before ? auditValue(field, before[field]) : "—",
      after: auditValue(field, after[field]),
    }));
}

/** Readable reason: an imported monthly breakdown becomes its lines, free text stays as is. */
export function readableHistoryReason(reason: string) {
  const detail = parsePeriodDetail(reason);
  return detail ? describePeriodDetail(detail).join(" | ") : reason;
}

export function buildCompensatoryHistoryCsv(rows: readonly CompensatoryHistoryRow[]) {
  const header = [
    "Tipo",
    "Fecha",
    "Concepto",
    "Detalle",
    "Neto del período",
    "Impacto en saldo",
    "Saldo resultante",
    "Registrado por",
    "Identificador",
    "Revisión",
  ];
  const typeNames = { period: "Período", movement: "Movimiento", request: "Solicitud" };
  const hours = (minutes: number | null) => (minutes === null ? "" : formatHistoryHours(minutes));
  return [
    header.map(csvCell).join(","),
    ...rows.map((row) =>
      [
        typeNames[row.kind],
        formatHistoryDate(row.date),
        row.reversed ? `${row.label} (revertido)` : row.label,
        [readableHistoryReason(row.reason), row.summary].filter(Boolean).join(" · "),
        hours(row.periodNetMinutes),
        row.balanceImpactMinutes === null
          ? "Sin efecto en el saldo"
          : hours(row.balanceImpactMinutes),
        hours(row.balanceAfterMinutes),
        row.actor,
        row.sourceId,
        row.revision,
      ]
        .map(csvCell)
        .join(","),
    ),
  ].join("\r\n");
}
