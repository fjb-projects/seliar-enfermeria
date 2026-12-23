/**
 * Situación de revista is free text in the staff directory ("TITULAR TD", "REEMPLAZANTE E.86"),
 * so exports group it. Planta (recorded as TITULAR) and interino are always exported. A
 * reemplazante holding an E. position ("REEMPLAZO E.70") accrues compensatory hours; a bare
 * reemplazante does not, so that group starts excluded.
 */
export type RevistaGroup = {
  key: string;
  label: string;
  always: boolean;
  count: number;
  /** Distinct directory texts in the group. */
  values: string[];
};

const ALWAYS = new Set(["planta", "interino"]);
/** Groups left out of an export unless the user includes them. */
export const DEFAULT_EXCLUDED_REVISTA = ["reemplazante"];
const LABELS: Record<string, string> = {
  planta: "Planta",
  interino: "Interino",
  "reemplazante-cargo": "Reemplazante con E.",
  reemplazante: "Reemplazante sin E.",
  "sin-dato": "Sin situación de revista",
};
const ORDER = ["planta", "interino", "reemplazante-cargo", "reemplazante"];

const clean = (status: string | null | undefined) => (status ?? "").trim().replace(/\s+/g, " ");
const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function revistaKey(status: string | null | undefined): string {
  const value = fold(clean(status));
  if (!value) return "sin-dato";
  if (/^(titular|planta)\b/.test(value)) return "planta";
  if (/^interin[oa]\b/.test(value)) return "interino";
  if (/^re+m?plaz/.test(value))
    return /\be\.?\s*\d+/.test(value) ? "reemplazante-cargo" : "reemplazante";
  return `otra:${value}`;
}

/** Any reemplazante, on the escalafón (with E.) or not. */
export function isReplacement(status: string | null | undefined) {
  return ["reemplazante", "reemplazante-cargo"].includes(revistaKey(status));
}

export function isAlwaysExported(status: string | null | undefined) {
  return ALWAYS.has(revistaKey(status));
}

/** Groups present in the roster; planta and interino are listed even without agents. */
export function revistaGroups(staff: { employmentStatus?: string | null }[]): RevistaGroup[] {
  const groups = new Map<string, RevistaGroup>();
  const group = (key: string, label: string) => {
    const known = groups.get(key);
    if (known) return known;
    const created = { key, label, always: ALWAYS.has(key), count: 0, values: [] as string[] };
    groups.set(key, created);
    return created;
  };
  for (const key of ALWAYS) group(key, LABELS[key]!);
  for (const person of staff) {
    const key = revistaKey(person.employmentStatus);
    const value = clean(person.employmentStatus);
    const entry = group(key, LABELS[key] ?? value);
    entry.count += 1;
    if (value && !entry.values.includes(value)) entry.values.push(value);
  }
  const rank = (key: string) =>
    key === "sin-dato" ? ORDER.length + 1 : ORDER.includes(key) ? ORDER.indexOf(key) : ORDER.length;
  for (const entry of groups.values()) entry.values.sort((a, b) => a.localeCompare(b, "es"));
  return [...groups.values()].sort(
    (a, b) => rank(a.key) - rank(b.key) || a.label.localeCompare(b.label, "es"),
  );
}
