import { guardContributions, type LedgerEntry } from "./compensatory-daily-ledger";

/** Guards of earlier rosters are shown but do not discount hours. */
export const REPLACEMENT_HOURS_START = "2027-01-01";
export const MAX_REPLACEMENT_MINUTES = 600_000;

export type ReplacementEntry = {
  id: string;
  staffId: string;
  kind: "causal" | "adjustment";
  date: string;
  detail: string;
  /** Always positive for a causal; an adjustment can subtract. */
  minutes: number;
  createdByName: string;
  createdAt: Date;
  voidedAt: Date | null;
  voidedByName: string | null;
  voidReason: string | null;
};
export type ReplacementRosterEntry = LedgerEntry & { status: "planned" | "confirmed" };
export type ReplacementGuard = {
  date: string;
  unit: string | null;
  startMinute: number;
  endMinute: number;
  minutes: number;
  /** False when the guard is older than the start of the count. */
  discounts: boolean;
};
export type ReplacementHours = {
  /** Hours loaded, with adjustments. */
  loadedMinutes: number;
  workedMinutes: number;
  balanceMinutes: number;
  lastGuardDate: string | null;
  /** Newest first. */
  guards: ReplacementGuard[];
  /** Guards of rosters still unconfirmed, next one first. They discount nothing. */
  planned: ReplacementGuard[];
};
export type ReplacementSummary = Pick<ReplacementHours, "balanceMinutes" | "lastGuardDate">;

/** Hours of one agent, from their loaded entries and their guards. */
export function computeReplacementHours(
  entries: Pick<ReplacementEntry, "minutes" | "voidedAt">[],
  roster: ReplacementRosterEntry[],
): ReplacementHours {
  const guards = (status: ReplacementRosterEntry["status"]) =>
    guardContributions(roster.filter((entry) => entry.status === status)).map(
      ({ entry, minutes }): ReplacementGuard => ({
        date: entry.date,
        unit: entry.unit,
        startMinute: entry.startMinute!,
        endMinute: entry.endMinute!,
        minutes,
        discounts: status === "confirmed" && entry.date >= REPLACEMENT_HOURS_START,
      }),
    );
  const confirmed = guards("confirmed").reverse();
  const loadedMinutes = entries
    .filter((entry) => !entry.voidedAt)
    .reduce((sum, entry) => sum + entry.minutes, 0);
  const workedMinutes = confirmed
    .filter((guard) => guard.discounts)
    .reduce((sum, guard) => sum + guard.minutes, 0);
  return {
    loadedMinutes,
    workedMinutes,
    balanceMinutes: loadedMinutes - workedMinutes,
    lastGuardDate: confirmed[0]?.date ?? null,
    guards: confirmed,
    planned: guards("planned"),
  };
}

/** Typed hours ("360", "12,5") in minutes, or null when they are not a valid positive amount. */
export function parseReplacementHours(value: string): number | null {
  if (!/^\d+([.,]\d{1,2})?$/.test(value.trim())) return null;
  const minutes = Math.round(Number(value.trim().replace(",", ".")) * 60);
  return minutes > 0 && minutes <= MAX_REPLACEMENT_MINUTES ? minutes : null;
}

export const displayReplacementDate = (date: string) => date.split("-").reverse().join("/");
