import { createHash } from "node:crypto";
import {
  isIsoCalendarDate,
  isPublicRequestEligible,
  officialNameKey,
  type PublicStaff,
} from "./compensatory-public.server";

export type ShiftChangeCoverage = "complete" | "partial";
export type PublicShiftChangeInput = {
  clientOperationId: string;
  requesterStaffId: string;
  requesterMobile: string;
  requesterEmail: string;
  counterpartStaffId: string;
  counterpartMobile: string;
  coverage: ShiftChangeCoverage;
  guardDate: string;
  returnDate: string;
  partialStart: string;
  partialEnd: string;
  note: string;
};
export type NewShiftChangeRequest = {
  clientOperationId: string;
  clientPayloadHash: string;
  requesterStaffId: string;
  requesterName: string;
  requesterMobile: string;
  requesterEmail: string;
  counterpartStaffId: string;
  counterpartName: string;
  counterpartMobile: string;
  coverage: ShiftChangeCoverage;
  guardDate: string;
  returnDate: string;
  partialStart: string | null;
  partialEnd: string | null;
  note: string | null;
};

export interface PublicShiftChangeTransaction {
  listActiveStaff(): Promise<PublicStaff[]>;
  serviceDay(): Promise<string>;
  lockOperation(operationId: string): Promise<void>;
  findOperation(operationId: string): Promise<{ clientPayloadHash: string } | null>;
  insertRequest(input: NewShiftChangeRequest): Promise<void>;
}
export interface PublicShiftChangeStore {
  transaction<T>(work: (tx: PublicShiftChangeTransaction) => Promise<T>): Promise<T>;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

function validate(input: PublicShiftChangeInput): PublicShiftChangeInput {
  const partial = input.coverage === "partial";
  const value: PublicShiftChangeInput = {
    clientOperationId: input.clientOperationId.toLowerCase(),
    requesterStaffId: input.requesterStaffId.toLowerCase(),
    requesterMobile: input.requesterMobile.trim(),
    requesterEmail: input.requesterEmail.trim(),
    counterpartStaffId: input.counterpartStaffId.toLowerCase(),
    counterpartMobile: input.counterpartMobile.trim(),
    coverage: input.coverage,
    guardDate: input.guardDate,
    returnDate: input.returnDate,
    partialStart: partial ? input.partialStart : "",
    partialEnd: partial ? input.partialEnd : "",
    note: input.note.trim(),
  };
  if (value.requesterStaffId === value.counterpartStaffId)
    throw new Error("Quien solicita y la contraparte deben ser agentes distintos.");
  for (const mobile of [value.requesterMobile, value.counterpartMobile])
    if (!mobile || mobile.length > 300) throw new Error("El móvil no es válido.");
  if (
    value.requesterEmail &&
    (value.requesterEmail.length > 255 || !emailPattern.test(value.requesterEmail))
  )
    throw new Error("El correo electrónico no es válido.");
  if (!isIsoCalendarDate(value.guardDate)) throw new Error("La fecha de la guardia no es válida.");
  if (!isIsoCalendarDate(value.returnDate)) throw new Error("La fecha de devolución no es válida.");
  if (
    partial &&
    (!timePattern.test(value.partialStart) ||
      !timePattern.test(value.partialEnd) ||
      value.partialStart === value.partialEnd)
  )
    throw new Error("El cambio parcial necesita un horario de inicio y otro de finalización.");
  if (value.note.length > 1000) throw new Error("La aclaración supera los 1000 caracteres.");
  return value;
}

export function createPublicShiftChangeService(store: PublicShiftChangeStore) {
  return {
    async submit(rawInput: PublicShiftChangeInput): Promise<{ state: "submitted" }> {
      const input = validate(rawInput);
      const clientPayloadHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
      return store.transaction(async (tx) => {
        await tx.lockOperation(input.clientOperationId);
        const existing = await tx.findOperation(input.clientOperationId);
        if (existing) {
          if (existing.clientPayloadHash !== clientPayloadHash)
            throw new Error("El identificador de operación ya fue usado con otros datos.");
          return { state: "submitted" };
        }

        const activeStaff = await tx.listActiveStaff();
        const identify = (id: string, role: string) => {
          const agent = activeStaff.find((item) => item.id === id);
          const sameName = agent
            ? activeStaff.filter(
                (item) => officialNameKey(item.name) === officialNameKey(agent.name),
              )
            : [];
          if (!agent || !isPublicRequestEligible(agent) || sameName.length !== 1)
            throw new Error(`No se pudo identificar a ${role}.`);
          return agent;
        };
        const requester = identify(input.requesterStaffId, "quien solicita");
        const counterpart = identify(input.counterpartStaffId, "la contraparte");

        const requesterEmail = requester.email?.trim() || input.requesterEmail;
        if (!emailPattern.test(requesterEmail) || requesterEmail.length > 255)
          throw new Error("El correo electrónico no es válido.");
        if (input.guardDate < (await tx.serviceDay()))
          throw new Error("La fecha de la guardia no puede ser una fecha pasada.");

        // The counterpart's address is never requested: Coordination resolves it when deciding.
        await tx.insertRequest({
          clientOperationId: input.clientOperationId,
          clientPayloadHash,
          requesterStaffId: requester.id,
          requesterName: requester.name,
          requesterMobile: input.requesterMobile,
          requesterEmail,
          counterpartStaffId: counterpart.id,
          counterpartName: counterpart.name,
          counterpartMobile: input.counterpartMobile,
          coverage: input.coverage,
          guardDate: input.guardDate,
          returnDate: input.returnDate,
          partialStart: input.partialStart || null,
          partialEnd: input.partialEnd || null,
          note: input.note || null,
        });
        return { state: "submitted" };
      });
    },
  };
}
