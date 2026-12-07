export type OperationalCondition = "operative" | "not-operative";

/** Reads the free-text "SI" / "NO" operational condition. Blank or unknown values are null. */
export function operationalCondition(
  status: string | null | undefined,
): OperationalCondition | null {
  const value = (status ?? "")
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  if (value === "si") return "operative";
  return value === "no" ? "not-operative" : null;
}
