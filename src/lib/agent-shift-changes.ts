import type { getShiftChangeWorkspace } from "./shift-change-coordination.functions";

type Workspace = Awaited<ReturnType<typeof getShiftChangeWorkspace>>;
export type AgentShiftChangeData = Pick<Workspace, "serviceDay" | "requests" | "audits">;

/** The changes an agent asked for or takes part in as counterpart, newest guard first. */
export function agentShiftChanges(workspace: Workspace, staffId: string): AgentShiftChangeData {
  const requests = workspace.requests
    .filter(
      (request) => request.requesterStaffId === staffId || request.counterpartStaffId === staffId,
    )
    .sort((a, b) => b.guardDate.localeCompare(a.guardDate));
  const ids = new Set(requests.map(({ id }) => id));
  return {
    serviceDay: workspace.serviceDay,
    requests,
    audits: workspace.audits.filter(({ requestId }) => ids.has(requestId)),
  };
}
