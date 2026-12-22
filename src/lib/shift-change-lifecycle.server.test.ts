import { describe, expect, it } from "vitest";
import {
  createShiftChangeService,
  type ShiftChangeAudit,
  type ShiftChangeNotice,
  type ShiftChangeRequest,
  type ShiftChangeStaff,
} from "./shift-change-lifecycle.server";

const now = new Date("2026-12-22T15:00:00.000Z");
const base: ShiftChangeRequest = {
  id: "request-1",
  requesterStaffId: "ana",
  requesterName: "Ana Pérez",
  requesterMobile: "Móvil 1",
  requesterEmail: "ana@example.org",
  counterpartStaffId: "luis",
  counterpartName: "Luis Gómez",
  counterpartMobile: "Móvil 2",
  coverage: "partial",
  guardDate: "2026-12-24",
  returnDate: "2026-12-30",
  partialStart: "08:00",
  partialEnd: "20:00",
  note: null,
  phase: "pending",
  version: 1,
  decisionAt: null,
  decisionByUserId: null,
  decisionReason: null,
  cancelledAt: null,
  cancellationByUserId: null,
  cancellationReason: null,
  createdAt: now,
};
const person = (id: string, email: string | null): ShiftChangeStaff => ({
  id,
  name: id,
  email,
  isActive: true,
  version: 1,
});

function setup({
  request = {},
  counterpart = {},
  actor = { isActive: true, isAdmin: true, name: "Coordinadora" } as {
    isActive: boolean;
    isAdmin: boolean;
    name: string;
  } | null,
}: {
  request?: Partial<ShiftChangeRequest>;
  counterpart?: Partial<ShiftChangeStaff>;
  actor?: { isActive: boolean; isAdmin: boolean; name: string } | null;
} = {}) {
  const state = { ...base, ...request };
  const staff = [person("ana", null), { ...person("luis", null), ...counterpart }];
  const audits: ShiftChangeAudit[] = [];
  const notices: ShiftChangeNotice[] = [];
  const operations = new Map<string, { payloadHash: string; resultId: string }>();
  let sequence = 0;
  const service = createShiftChangeService(
    {
      transaction: (work) =>
        work({
          findActor: async () => actor,
          listStaff: async () => staff,
          listRequests: async () => [state],
          listAudits: async () => audits,
          findStaff: async (id) => staff.find((item) => item.id === id) ?? null,
          lockRequest: async (id) => (id === state.id ? { ...state } : null),
          updateRequest: async (_id, expected, changes) => {
            expect(expected).toBe(state.version);
            Object.assign(state, changes);
          },
          insertAudit: async (audit) => void audits.push(audit),
          insertNotice: async (notice) => void notices.push(notice),
          lockOperation: async () => {},
          findOperation: async (user, id) => operations.get(`${user}:${id}`) ?? null,
          insertOperation: async (user, id, _action, payloadHash, resultId) =>
            void operations.set(`${user}:${id}`, { payloadHash, resultId }),
          databaseNow: async () => now,
          serviceDay: async () => "2026-12-22",
        }),
    },
    () => `id-${++sequence}`,
  );
  return { service, state, audits, notices };
}
const approve = {
  requestId: "request-1",
  expectedVersion: 1,
  decision: "approve" as const,
  reason: "Autorizado",
  clientOperationId: "op-1",
};
const cancel = {
  requestId: "request-1",
  expectedVersion: 1,
  reason: "Se arrepintieron",
  clientOperationId: "op-2",
};

describe("shift change decisions", () => {
  it("approves once, audits it and queues one notice per recipient", async () => {
    const { service, state, audits, notices } = setup({
      counterpart: { email: "luis@example.org" },
    });
    await service.decide("admin", approve);
    await service.decide("admin", approve);
    expect(state).toMatchObject({
      phase: "approved",
      version: 2,
      decisionByUserId: "admin",
      decisionReason: "Autorizado",
      decisionAt: now,
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      action: "approved",
      actorName: "Coordinadora",
      versionBefore: 1,
      versionAfter: 2,
    });
    expect(
      notices.map(({ recipientKind, recipient, status }) => [recipientKind, recipient, status]),
    ).toEqual([
      ["requester", "ana@example.org", "pending_review"],
      ["counterpart", "luis@example.org", "pending_review"],
      ["admin", null, "pending_recipient"],
    ]);
    expect(notices.every((notice) => notice.decisionVersion === 2)).toBe(true);
  });

  it("decides without blocking when the counterpart has no email", async () => {
    const { service, state, notices } = setup();
    await service.decide("admin", { ...approve, decision: "reject" });
    expect(state.phase).toBe("rejected");
    expect(notices[1]).toMatchObject({
      recipientKind: "counterpart",
      recipient: null,
      status: "pending_recipient",
    });
  });

  it("writes to each agent about the change and the outcome", async () => {
    const { service, notices } = setup();
    await service.decide("admin", { ...approve, decision: "reject", reason: "Sin cobertura" });
    const [requester, counterpart] = notices;
    expect(requester!.subject).toBe("Resolución de cambio de guardia: rechazada");
    expect(requester!.text).toContain("Hola Ana Pérez,");
    expect(requester!.text).toContain("con Luis Gómez fue rechazada");
    expect(counterpart!.text).toContain("Hola Luis Gómez,");
    expect(counterpart!.text).toContain("que Ana Pérez registró con vos fue rechazada");
    for (const notice of [requester!, counterpart!]) {
      expect(notice.text).toContain("Fecha de la guardia: 24/12/2026");
      expect(notice.text).toContain("Fecha de devolución: 30/12/2026");
      expect(notice.text).toContain("parcial, de 08:00 a 20:00");
      expect(notice.text).toContain("Fundamento: Sin cobertura");
    }
  });

  it("rejects reuse of an operation with a different decision", async () => {
    const { service } = setup();
    await service.decide("admin", approve);
    await expect(service.decide("admin", { ...approve, decision: "reject" })).rejects.toThrow(
      "ya fue usada",
    );
  });

  it.each([
    ["a stale version", { version: 3 }, {}, "cambió"],
    ["an already resolved request", { phase: "rejected" as const }, {}, "no está pendiente"],
    ["a past guard", { guardDate: "2026-12-21" }, {}, "fecha pasada"],
    ["an inactive counterpart", {}, { isActive: false }, "inactivos"],
  ])("does not approve %s", async (_name, request, counterpart, message) => {
    const { service, audits, notices } = setup({ request, counterpart });
    await expect(service.decide("admin", approve)).rejects.toThrow(message);
    expect(audits).toHaveLength(0);
    expect(notices).toHaveLength(0);
  });

  it("requires a reason", async () => {
    await expect(setup().service.decide("admin", { ...approve, reason: "  " })).rejects.toThrow(
      "motivo",
    );
  });

  it.each([
    null,
    { isActive: false, isAdmin: true, name: "x" },
    { isActive: true, isAdmin: false, name: "x" },
  ])("denies every operation to a non-administrator: %j", async (actor) => {
    const { service, state } = setup({ actor });
    await expect(service.getWorkspace("user")).rejects.toThrow("administración");
    await expect(service.decide("user", approve)).rejects.toThrow("administración");
    await expect(service.cancel("user", cancel)).rejects.toThrow("administración");
    expect(state.phase).toBe("pending");
  });
});

describe("shift change cancellation", () => {
  it("cancels an approved change before its date and keeps the trail", async () => {
    const { service, state, audits, notices } = setup({ request: { phase: "approved" } });
    await service.cancel("admin", cancel);
    expect(state).toMatchObject({ phase: "cancelled", cancellationReason: "Se arrepintieron" });
    expect(audits[0]).toMatchObject({ action: "cancelled", reason: "Se arrepintieron" });
    expect(notices).toHaveLength(0);
  });

  it.each([
    [{ phase: "approved" as const, guardDate: "2026-12-22" }, "día de la guardia"],
    [{ phase: "rejected" as const }, "pendientes o aprobadas"],
  ])("refuses %j", async (request, message) => {
    await expect(setup({ request }).service.cancel("admin", cancel)).rejects.toThrow(message);
  });
});
