/** Why a resolution email was not accepted. Never carries the recipient or secrets. */
export type ResolutionEmailFailure = {
  reason: string;
  field?: string;
  status?: number;
  code?: string;
};
export type ResolutionEmailSendResult = { status: string; failure?: ResolutionEmailFailure };

const invalidFields: Record<string, string> = {
  apiKey: "la clave de Resend (EMAIL_API_KEY) no es válida",
  from: "el remitente configurado (EMAIL_FROM) no tiene un formato válido",
  to: "el destinatario no tiene un formato válido",
  idempotencyKey: "la clave de la operación no es válida",
  content: "el asunto o el texto no son válidos",
};

const reasons: Record<string, string> = {
  provider_rejected: "Resend rechazó el correo",
  rate_limited: "se superó el límite de envíos de Resend",
  network_error: "no se pudo confirmar la conexión con Resend",
  provider_server_error: "Resend tuvo un error interno",
  provider_conflict: "Resend todavía procesa un intento anterior",
  invalid_provider_response: "Resend devolvió una respuesta inesperada",
};

/** Explanation for Coordination plus the technical detail needed to trace it. */
export function resolutionEmailFailureText({ status, failure }: ResolutionEmailSendResult): string {
  if (!failure) return status === "failed" ? "Motivo: el servidor no informó el motivo." : "";
  const { reason, field, status: httpStatus, code } = failure;
  const explanation =
    reason === "invalid_input"
      ? `el correo no salió de la app; ${invalidFields[field ?? ""] ?? "un dato del envío no es válido"}`
      : (reasons[reason] ?? "el envío no fue aceptado");
  const detail = [
    field ? `${reason}: ${field}` : reason,
    httpStatus ? `HTTP ${httpStatus}` : "",
    code ?? "",
  ].filter(Boolean);
  return `Motivo: ${explanation} (${detail.join(", ")}).`;
}
