import { createHash } from "node:crypto";
import type { NewShiftChangeRequest } from "./shift-change-public.server";

export type ShiftChangePhase = "pending" | "approved" | "rejected" | "cancelled";
export type ShiftChangeRequest = Omit<
  NewShiftChangeRequest,
  "clientOperationId" | "clientPayloadHash"
> & {
  id: string;
  phase: ShiftChangePhase;
  version: number;
  decisionAt: Date | null;
  decisionByUserId: string | null;
  decisionReason: string | null;
  cancelledAt: Date | null;
  cancellationByUserId: string | null;
  cancellationReason: string | null;
  createdAt: Date;
};
export type ShiftChangeStaff = {
  id: string;
  name: string;
  email: string | null;
  isActive: boolean;
  version: number;
};
export type ShiftChangeAudit = {
  id: string;
  requestId: string;
  actorUserId: string;
  actorName: string;
  action: "approved" | "rejected" | "cancelled";
  occurredAt: Date;
  reason: string;
  versionBefore: number;
  versionAfter: number;
};
export type ShiftChangeNotice = {
  id: string;
  requestId: string;
  decisionVersion: number;
  decision: "approved" | "rejected";
  recipientKind: "requester" | "counterpart" | "admin";
  recipient: string | null;
  status: "pending_review" | "pending_recipient";
  reason: string;
  subject: string;
  text: string;
  createdAt: Date;
};

export interface ShiftChangeTransaction {
  findActor(userId: string): Promise<{ isActive: boolean; isAdmin: boolean; name: string } | null>;
  listStaff(): Promise<ShiftChangeStaff[]>;
  listRequests(): Promise<ShiftChangeRequest[]>;
  listAudits(): Promise<ShiftChangeAudit[]>;
  findStaff(staffId: string): Promise<ShiftChangeStaff | null>;
  lockRequest(requestId: string): Promise<ShiftChangeRequest | null>;
  updateRequest(
    requestId: string,
    expectedVersion: number,
    changes: Partial<ShiftChangeRequest>,
  ): Promise<void>;
  insertAudit(audit: ShiftChangeAudit): Promise<void>;
  insertNotice(notice: ShiftChangeNotice): Promise<void>;
  lockOperation(actorUserId: string, operationId: string): Promise<void>;
  findOperation(
    actorUserId: string,
    operationId: string,
  ): Promise<{ payloadHash: string; resultId: string } | null>;
  insertOperation(
    actorUserId: string,
    operationId: string,
    action: string,
    payloadHash: string,
    resultId: string,
  ): Promise<void>;
  databaseNow(): Promise<Date>;
  serviceDay(): Promise<string>;
}
export interface ShiftChangeStore {
  transaction<T>(work: (tx: ShiftChangeTransaction) => Promise<T>): Promise<T>;
}

type ResolutionInput = {
  requestId: string;
  expectedVersion: number;
  reason: string;
  clientOperationId: string;
};

const displayDate = (value: string) => value.split("-").reverse().join("/");

function decisionTexts(request: ShiftChangeRequest, decisionLabel: string, reason: string) {
  const details = [
    `Fecha de la guardia: ${displayDate(request.guardDate)}`,
    `Fecha de devolución: ${displayDate(request.returnDate)}`,
    request.coverage === "complete"
      ? "Cobertura: completa, toda la guardia"
      : `Cobertura: parcial, de ${request.partialStart} a ${request.partialEnd}`,
    "",
    `Fundamento: ${reason}`,
  ];
  const closing = ["", "Este mensaje comunica la resolución registrada por Coordinación."];
  return {
    requester: [
      `Hola ${request.requesterName},`,
      "",
      `Tu solicitud de cambio de guardia con ${request.counterpartName} fue ${decisionLabel}.`,
      "",
      ...details,
      ...closing,
    ].join("\n"),
    counterpart: [
      `Hola ${request.counterpartName},`,
      "",
      `La solicitud de cambio de guardia que ${request.requesterName} registró con vos fue ${decisionLabel}.`,
      "",
      ...details,
      ...closing,
    ].join("\n"),
    admin: [
      "Se registró una resolución de cambio de guardia.",
      `Solicitud: ${request.id}`,
      `Solicita: ${request.requesterName}`,
      `Contraparte: ${request.counterpartName}`,
      `Resolución: ${decisionLabel}`,
      ...details,
    ].join("\n"),
  };
}

export function createShiftChangeService(
  store: ShiftChangeStore,
  newId: () => string = () => crypto.randomUUID(),
) {
  async function admin(tx: ShiftChangeTransaction, actorId: string) {
    const actor = await tx.findActor(actorId);
    if (!actor?.isActive || !actor.isAdmin) throw new Error("Se requiere administración vigente.");
    return actor;
  }

  /** Guards, replay protection and audit shared by every resolution of a request. */
  async function resolve(
    actorId: string,
    input: ResolutionInput,
    action: ShiftChangeAudit["action"],
    apply: (
      tx: ShiftChangeTransaction,
      request: ShiftChangeRequest,
      context: { reason: string; at: Date },
    ) => Promise<Partial<ShiftChangeRequest>>,
  ) {
    const reason = input.reason.trim();
    if (!reason || reason.length > 1000)
      throw new Error("El motivo es obligatorio y debe tener hasta 1000 caracteres.");
    if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1)
      throw new Error("La versión de la solicitud no es válida.");
    const operationAction = `shift_change_${action}`;
    const payloadHash = createHash("sha256")
      .update(
        JSON.stringify({
          action: operationAction,
          requestId: input.requestId,
          expectedVersion: input.expectedVersion,
          reason,
        }),
      )
      .digest("hex");
    return store.transaction(async (tx) => {
      const actor = await admin(tx, actorId);
      await tx.lockOperation(actorId, input.clientOperationId);
      const previous = await tx.findOperation(actorId, input.clientOperationId);
      if (previous) {
        if (previous.payloadHash !== payloadHash)
          throw new Error("La clave de operación ya fue usada con otros datos.");
        return { id: previous.resultId };
      }
      const request = await tx.lockRequest(input.requestId);
      if (!request) throw new Error("No se encontró la solicitud.");
      if (request.version !== input.expectedVersion)
        throw new Error("La solicitud cambió; actualiza la lista.");
      const at = await tx.databaseNow();
      const changes = await apply(tx, request, { reason, at });
      const versionAfter = request.version + 1;
      await tx.updateRequest(request.id, request.version, {
        ...changes,
        phase: action,
        version: versionAfter,
      });
      await tx.insertAudit({
        id: newId(),
        requestId: request.id,
        actorUserId: actorId,
        actorName: actor.name,
        action,
        occurredAt: at,
        reason,
        versionBefore: request.version,
        versionAfter,
      });
      await tx.insertOperation(
        actorId,
        input.clientOperationId,
        operationAction,
        payloadHash,
        request.id,
      );
      return { id: request.id };
    });
  }

  return {
    async getWorkspace(actorId: string) {
      return store.transaction(async (tx) => {
        await admin(tx, actorId);
        return {
          serviceDay: await tx.serviceDay(),
          staff: await tx.listStaff(),
          requests: await tx.listRequests(),
          audits: await tx.listAudits(),
        };
      });
    },

    async decide(actorId: string, input: ResolutionInput & { decision: "approve" | "reject" }) {
      const phase = input.decision === "approve" ? "approved" : "rejected";
      return resolve(actorId, input, phase, async (tx, request, { reason, at }) => {
        if (request.phase !== "pending")
          throw new Error("La solicitud no está pendiente de decisión.");
        if (request.guardDate < (await tx.serviceDay()))
          throw new Error("No se pueden resolver solicitudes con fecha pasada.");
        const requester = await tx.findStaff(request.requesterStaffId);
        const counterpart = await tx.findStaff(request.counterpartStaffId);
        if (phase === "approved" && !(requester?.isActive && counterpart?.isActive))
          throw new Error("No se pueden aprobar cambios con agentes inactivos.");

        const decisionLabel = phase === "approved" ? "aprobada" : "rechazada";
        const texts = decisionTexts(request, decisionLabel, reason);
        for (const [recipientKind, address] of [
          ["requester", request.requesterEmail],
          ["counterpart", counterpart?.email],
          ["admin", null],
        ] as const) {
          const recipient = address?.trim() || null;
          await tx.insertNotice({
            id: newId(),
            requestId: request.id,
            decisionVersion: request.version + 1,
            decision: phase,
            recipientKind,
            recipient,
            status: recipient ? "pending_review" : "pending_recipient",
            reason,
            subject: `Resolución de cambio de guardia: ${decisionLabel}`,
            text: texts[recipientKind],
            createdAt: at,
          });
        }
        return { decisionAt: at, decisionByUserId: actorId, decisionReason: reason };
      });
    },

    async cancel(actorId: string, input: ResolutionInput) {
      return resolve(actorId, input, "cancelled", async (tx, request, { reason, at }) => {
        if (request.phase !== "pending" && request.phase !== "approved")
          throw new Error("Solo se pueden cancelar solicitudes pendientes o aprobadas.");
        if (request.phase === "approved" && request.guardDate <= (await tx.serviceDay()))
          throw new Error("No se puede cancelar un cambio desde el día de la guardia.");
        return { cancelledAt: at, cancellationByUserId: actorId, cancellationReason: reason };
      });
    },
  };
}
