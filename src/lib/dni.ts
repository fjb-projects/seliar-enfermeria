export function canonicalizeDni(value: string): string {
  if (typeof value !== "string" || !/^[\d.\s]+$/.test(value)) {
    throw new Error("El DNI debe contener solo números, puntos o espacios.");
  }
  const dni = value.replace(/[.\s]/g, "");
  if (!/^\d{7,8}$/.test(dni)) throw new Error("El DNI ingresado no es válido.");
  return dni;
}

type DniHolder = { id: string; dni: string; name: string };

/** The canonical new DNI, or null when it is the current one. Throws when it cannot be used. */
export function dniCorrection(
  value: string,
  current: DniHolder,
  staff: readonly DniHolder[],
): string | null {
  const dni = canonicalizeDni(value);
  if (dni === current.dni) return null;
  const holder = staff.find((person) => person.id !== current.id && person.dni === dni);
  if (holder) throw new Error(`Ya existe un agente con ese DNI: ${holder.name}.`);
  return dni;
}
