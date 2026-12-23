import { z } from "zod";

export type PublicAgentOption = { id: string; name: string; hasProfileEmail: boolean };

export const MOBILE_CHOICES = [
  "Móvil 1",
  "Móvil 2",
  "Móvil 3",
  "Móvil 4",
  "Móvil 5",
  "Móvil 6",
  "Móvil 7",
  "Móvil 9",
  "Móvil 11",
  "Móvil 12",
  "Móvil 15",
  "Móvil 26",
  "Móvil Flotante",
  "Otro Movil no Nomenclado",
] as const;

/** Must match the address configured in EMAIL_FROM. */
export const RESOLUTION_EMAIL_SENDER = {
  name: "Coordinación de Enfermería · SeLIAR",
  address: "notificaciones@enfermeriaseliar.com.ar",
} as const;

export function resolveUniquePublicAgentId(
  agents: PublicAgentOption[],
  officialName: string,
): string | undefined {
  const matches = agents.filter((agent) => agent.name === officialName);
  return matches.length === 1 ? matches[0]?.id : undefined;
}

export function uniqueAgent(agents: PublicAgentOption[], id: string) {
  const agent = agents.find((option) => option.id === id);
  return agent && resolveUniquePublicAgentId(agents, agent.name) === id ? agent : undefined;
}

export function normalizeAgentSearch(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().trim();
}

export function isMobileChoice(value: string) {
  return (MOBILE_CHOICES as readonly string[]).includes(value);
}

const emailSchema = z.string().trim().max(255).email();

/** Same rule as the send step, so an address accepted here can be used later. */
export function isValidEmail(value: string) {
  return emailSchema.safeParse(value).success;
}

export function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
