import { requireAdministrator, type AccessSession } from "./access";
import type { PendingDecisions } from "./coordination-pending";

export async function readPendingDecisions(
  session: AccessSession | null,
  count: () => Promise<PendingDecisions>,
) {
  requireAdministrator(session);
  return count();
}
