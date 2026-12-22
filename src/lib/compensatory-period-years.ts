/** Monthly periods start here: 2024 and 2025 are covered by a single annual balance. */
const FIRST_MONTHLY_PERIOD_YEAR = 2026;

/**
 * Years whose months can be recorded, most recent first. The previous year stays open so that
 * December can be closed, and any of its months corrected, after the new year starts.
 */
export function monthlyPeriodYears(serviceYear: number): number[] {
  return [serviceYear, serviceYear - 1].filter((year) => year >= FIRST_MONTHLY_PERIOD_YEAR);
}
