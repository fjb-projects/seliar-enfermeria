import { describe, expect, it } from "vitest";
import { agentShiftChanges } from "./agent-shift-changes";

const request = (
  id: string,
  requesterStaffId: string,
  counterpartStaffId: string,
  date: string,
) => ({
  id,
  requesterStaffId,
  counterpartStaffId,
  guardDate: date,
});

describe("agentShiftChanges", () => {
  it("keeps only the agent's changes, on either side, newest guard first, with their audits", () => {
    const workspace = {
      serviceDay: "2026-12-22",
      staff: [{ id: "ana", email: "ana@example.org" }],
      requests: [
        request("r1", "ana", "luis", "2026-12-20"),
        request("r2", "luis", "carla", "2026-12-21"),
        request("r3", "carla", "ana", "2026-12-28"),
      ],
      audits: [{ requestId: "r1" }, { requestId: "r2" }],
    };
    const result = agentShiftChanges(workspace as never, "ana");
    expect(result.requests.map(({ id }) => id)).toEqual(["r3", "r1"]);
    expect(result.audits).toEqual([{ requestId: "r1" }]);
    expect(result).not.toHaveProperty("staff");
  });
});
