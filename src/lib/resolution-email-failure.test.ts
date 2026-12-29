import { describe, expect, it, vi } from "vitest";
import { decideAndNotify } from "./compensatory-decision-email-flow";
import { resolutionEmailFailureText } from "./resolution-email-failure";

describe("resolution email failure text", () => {
  it.each([
    [{ reason: "invalid_input", field: "from" }, /EMAIL_FROM.*\(invalid_input: from\)/],
    [{ reason: "invalid_input", field: "apiKey" }, /EMAIL_API_KEY.*\(invalid_input: apiKey\)/],
    [
      { reason: "provider_rejected", status: 403, code: "invalid_api_key" },
      /Resend rechazó.*\(provider_rejected, HTTP 403, invalid_api_key\)/,
    ],
    [{ reason: "rate_limited", code: "daily_quota_exceeded" }, /límite.*daily_quota_exceeded/],
    [{ reason: "network_error" }, /Resend.*\(network_error\)/],
  ])("explains %o and keeps its technical detail", (failure, expected) => {
    expect(resolutionEmailFailureText({ status: "failed", failure })).toMatch(expected);
  });

  it("keeps the technical detail of an unknown reason", () => {
    expect(
      resolutionEmailFailureText({ status: "failed", failure: { reason: "something_new" } }),
    ).toContain("something_new");
  });

  it("says so when a failed send carries no reason", () => {
    expect(resolutionEmailFailureText({ status: "failed" })).toContain("no informó el motivo");
  });

  it("adds nothing when the send did not fail", () => {
    expect(resolutionEmailFailureText({ status: "accepted" })).toBe("");
    expect(resolutionEmailFailureText({ status: "pending_configuration" })).toBe("");
  });

  it("reaches the decision result shown after deciding and sending", async () => {
    const failure = { reason: "invalid_input", field: "from" };
    const result = await decideAndNotify(
      {
        requestId: "request-1",
        expectedVersion: 1,
        recipient: "ana@example.org",
        notificationOperationId: "operation-1",
      },
      {
        decide: vi.fn().mockResolvedValue(undefined),
        list: vi
          .fn()
          .mockResolvedValue([
            { id: "n1", recipientKind: "requester", decisionVersion: 2, status: "pending_review" },
          ]),
        send: vi.fn().mockResolvedValue({ status: "failed", failure }),
      },
    );
    expect(result).toEqual({ kind: "notification", status: "failed", failure });
  });
});
