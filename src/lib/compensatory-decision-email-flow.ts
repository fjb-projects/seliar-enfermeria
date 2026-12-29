import type { ResolutionEmailFailure, ResolutionEmailSendResult } from "./resolution-email-failure";

type Notification = { id: string; recipientKind: string; decisionVersion: number; status: string };
type SendInput = { notificationId: string; recipient: string; confirmed: true; clientOperationId: string };
export type DecisionEmailResult =
  | { kind: "notification"; status: string; failure?: ResolutionEmailFailure }
  | { kind: "pending" }
  | { kind: "uncertain" };

type DecisionEmailApi = {
  decide: () => Promise<unknown>;
  list: (requestId: string) => Promise<Notification[]>;
  send: (data: SendInput) => Promise<ResolutionEmailSendResult>;
};
export type DecisionRecipient = {
  kind: "requester" | "counterpart";
  recipient: string;
  notificationOperationId: string;
};

async function sendNotice(
  notices: Notification[],
  decisionVersion: number,
  target: DecisionRecipient,
  send: DecisionEmailApi["send"],
): Promise<DecisionEmailResult> {
  const matches = notices.filter((item) =>
    item.recipientKind === target.kind && item.decisionVersion === decisionVersion,
  );
  if (matches.length !== 1) return { kind: "pending" };
  const notice = matches[0]!;
  if (["accepted", "delivered", "sending", "uncertain"].includes(notice.status))
    return { kind: "notification", status: notice.status };
  if (!["pending_review", "pending_recipient", "pending_configuration", "failed"].includes(notice.status))
    return { kind: "pending" };
  try {
    const result = await send({
      notificationId: notice.id,
      recipient: target.recipient,
      confirmed: true,
      clientOperationId: target.notificationOperationId,
    });
    return { kind: "notification", ...result };
  } catch {
    return { kind: "uncertain" };
  }
}

/** Decision persistence is authoritative; notification can never roll it back. */
export async function decideAndNotifyAll(
  input: { requestId: string; expectedVersion: number; recipients: DecisionRecipient[] },
  api: DecisionEmailApi,
): Promise<Array<{ kind: DecisionRecipient["kind"]; result: DecisionEmailResult }>> {
  await api.decide();
  if (!input.recipients.length) return [];
  let notices: Notification[];
  try {
    notices = await api.list(input.requestId);
  } catch {
    return input.recipients.map(({ kind }) => ({ kind, result: { kind: "pending" } }));
  }
  const results = [];
  for (const target of input.recipients)
    results.push({
      kind: target.kind,
      result: await sendNotice(notices, input.expectedVersion + 1, target, api.send),
    });
  return results;
}

export async function decideAndNotify(
  input: { requestId: string; expectedVersion: number; recipient: string; notificationOperationId: string },
  api: DecisionEmailApi,
): Promise<DecisionEmailResult> {
  const { requestId, expectedVersion, recipient, notificationOperationId } = input;
  const [sent] = await decideAndNotifyAll(
    { requestId, expectedVersion, recipients: [{ kind: "requester", recipient, notificationOperationId }] },
    api,
  );
  return sent!.result;
}
