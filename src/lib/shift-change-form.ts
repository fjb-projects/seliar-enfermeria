import { isPastCompensatoryDate } from "./compensatory-public-client";
import { isMobileChoice, isValidDate, isValidEmail, type PublicAgentOption } from "./public-agents";

export type ShiftChangeDraft = {
  requesterStaffId: string;
  requesterMobile: string;
  requesterEmail: string;
  counterpartStaffId: string;
  counterpartMobile: string;
  coverage: "complete" | "partial";
  guardDate: string;
  returnDate: string;
  partialStart: string;
  partialEnd: string;
  note: string;
};

export const EMPTY_SHIFT_CHANGE: ShiftChangeDraft = {
  requesterStaffId: "",
  requesterMobile: "",
  requesterEmail: "",
  counterpartStaffId: "",
  counterpartMobile: "",
  coverage: "complete",
  guardDate: "",
  returnDate: "",
  partialStart: "",
  partialEnd: "",
  note: "",
};

/** One message per field that blocks the request. The counterpart's email never does. */
export function shiftChangeErrors(
  draft: ShiftChangeDraft,
  requester: PublicAgentOption | undefined,
  counterpart: PublicAgentOption | undefined,
  today = new Date(),
): Partial<Record<keyof ShiftChangeDraft, string>> {
  const errors: Partial<Record<keyof ShiftChangeDraft, string>> = {};
  if (!requester) errors.requesterStaffId = "Elegí un agente con nombre único.";
  if (!counterpart) errors.counterpartStaffId = "Elegí un agente con nombre único.";
  else if (counterpart.id === requester?.id)
    errors.counterpartStaffId = "La contraparte debe ser otro agente.";
  if (!isMobileChoice(draft.requesterMobile)) errors.requesterMobile = "Seleccioná un móvil.";
  if (!isMobileChoice(draft.counterpartMobile)) errors.counterpartMobile = "Seleccioná un móvil.";
  if (!requester?.hasProfileEmail && !isValidEmail(draft.requesterEmail))
    errors.requesterEmail = "Ingresá un correo electrónico válido.";
  if (!isValidDate(draft.guardDate)) errors.guardDate = "Ingresá una fecha válida.";
  else if (isPastCompensatoryDate(draft.guardDate, today))
    errors.guardDate = "Elegí hoy o una fecha posterior.";
  if (!isValidDate(draft.returnDate)) errors.returnDate = "Ingresá una fecha válida.";
  if (draft.coverage === "partial") {
    if (!draft.partialStart) errors.partialStart = "Ingresá la hora de inicio.";
    if (!draft.partialEnd) errors.partialEnd = "Ingresá la hora de finalización.";
    else if (draft.partialStart === draft.partialEnd)
      errors.partialEnd = "Debe ser distinta de la hora de inicio.";
  }
  return errors;
}

/** Messages the server raises for data that a plain retry cannot fix. */
export function shiftChangeRejectionMessage(error: unknown): string | null {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return (
    [
      "La fecha de la guardia no puede ser una fecha pasada.",
      "No se pudo identificar a quien solicita.",
      "No se pudo identificar a la contraparte.",
      "El correo electrónico no es válido.",
    ].find((known) => message.includes(known)) ?? null
  );
}

export const displayShiftDate = (value: string) => value.split("-").reverse().join("/");

export function shiftCoverageLabel(request: {
  coverage: string;
  partialStart: string | null;
  partialEnd: string | null;
}) {
  return request.coverage === "partial"
    ? `Parcial, de ${request.partialStart} a ${request.partialEnd}`
    : "Completa, toda la guardia";
}

export const shiftChangePhases = {
  pending: "Pendiente de decisión",
  approved: "Aprobado",
  rejected: "Rechazado",
  cancelled: "Cancelado",
} as const;

/** A pending request whose guard already passed can no longer be decided. */
export function shiftChangeStatus(
  request: { phase: keyof typeof shiftChangePhases; guardDate: string },
  serviceDay: string,
) {
  return request.phase === "pending" && request.guardDate < serviceDay
    ? "Sin resolución · Fecha vencida"
    : shiftChangePhases[request.phase];
}

export const displayShiftTime = (value: Date | string) =>
  new Date(value).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour12: false,
  });
