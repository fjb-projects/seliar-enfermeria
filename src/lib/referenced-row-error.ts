/**
 * Whether the database refused a deletion because other rows still use the record. Drizzle wraps
 * the driver error in `cause`, and PostgreSQL 18 reports ON DELETE RESTRICT as 23001 (23503 before).
 */
export function isReferencedRowError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && (error.code === "23503" || error.code === "23001")) return true;
  return "cause" in error && error.cause !== error && isReferencedRowError(error.cause);
}
