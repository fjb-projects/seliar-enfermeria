// The staff roster marks a nursing degree with a trailing "L" on the registration number.
export function hasNursingDegree(registrationNumber: string | null | undefined) {
  return /\d\s*L\.?\s*$/i.test(registrationNumber ?? "");
}
