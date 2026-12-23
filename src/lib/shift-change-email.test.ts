import { describe, expect, it, vi } from "vitest";
import { decideAndNotifyAll } from "./compensatory-decision-email-flow";
import { renderResolutionEmailHtml } from "./compensatory-email-template";
import { sendResolutionEmail } from "./compensatory-resend.server";

const notice = (recipientKind: string) => ({
  id: `notice-${recipientKind}`,
  recipientKind,
  decisionVersion: 2,
  status: "pending_review",
});
const recipients = [
  { kind: "requester" as const, recipient: "ana@example.org", notificationOperationId: "op-a" },
  { kind: "counterpart" as const, recipient: "luis@example.org", notificationOperationId: "op-b" },
];

describe("shift change decision emails", () => {
  it("sends one notice per chosen agent and isolates a failure", async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(new Error("lost"))
      .mockResolvedValueOnce({ status: "accepted" });
    const results = await decideAndNotifyAll(
      { requestId: "r", expectedVersion: 1, recipients },
      {
        decide: async () => {},
        list: async () => [notice("requester"), notice("counterpart"), notice("admin")],
        send,
      },
    );
    expect(results).toEqual([
      { kind: "requester", result: { kind: "uncertain" } },
      { kind: "counterpart", result: { kind: "notification", status: "accepted" } },
    ]);
    expect(send.mock.calls.map(([data]) => [data.notificationId, data.recipient])).toEqual([
      ["notice-requester", "ana@example.org"],
      ["notice-counterpart", "luis@example.org"],
    ]);
  });

  it("only decides when nobody is to be notified", async () => {
    const decide = vi.fn().mockResolvedValue(undefined);
    const list = vi.fn();
    expect(
      await decideAndNotifyAll(
        { requestId: "r", expectedVersion: 1, recipients: [] },
        { decide, list, send: vi.fn() },
      ),
    ).toEqual([]);
    expect(decide).toHaveBeenCalledOnce();
    expect(list).not.toHaveBeenCalled();
  });

  it("uses its own heading and leaves the compensatory one as default", async () => {
    const content = { subject: "Resolución de cambio de guardia: aprobada", text: "Hola" };
    expect(renderResolutionEmailHtml(content)).toContain("RESOLUCIÓN DE COMPENSATORIO");
    const fetcher = vi.fn().mockResolvedValue(Response.json({ id: "provider-1" }));
    await sendResolutionEmail({
      apiKey: "test",
      from: "from@example.org",
      to: "ana@example.org",
      idempotencyKey: "key",
      content: { ...content, heading: "RESOLUCIÓN DE CAMBIO DE GUARDIA" },
      fetcher,
    });
    const body = JSON.parse(fetcher.mock.calls[0]![1].body as string) as { html: string };
    expect(body.html).toContain("RESOLUCIÓN DE CAMBIO DE GUARDIA");
    expect(body.html).toContain("Solicitud aprobada");
    expect(body.html).not.toContain("COMPENSATORIO");
  });
});
