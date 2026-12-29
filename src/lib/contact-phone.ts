export type ContactPhone = {
  /** What the list shows and copies. */
  label: string;
  call: string | null;
  /** Null when the area code is missing: guessing it could reach another person. */
  whatsapp: string | null;
};

// Argentine area codes of three digits. 11 has two and every other one has four.
const threeDigitAreas = new Set(
  (
    "220 221 223 230 236 237 249 260 261 263 264 266 280 291 294 297 298 299 336 341 342 343 " +
    "345 348 351 353 358 362 364 370 376 379 380 381 383 385 387 388"
  ).split(" "),
);

const areaLength = (digits: string) =>
  digits.startsWith("11") ? 2 : threeDigitAreas.has(digits.slice(0, 3)) ? 3 : 4;

/** The ten national digits, without the 0, 15 and +54 9 prefixes; null when incomplete. */
function nationalNumber(value: string) {
  let digits = value.replace(/\D/g, "").replace(/^00/, "");
  if (digits.length > 11 && digits.startsWith("54")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("9")) digits = digits.slice(1);
  digits = digits.replace(/^0/, "");
  const area = areaLength(digits);
  if (digits.length === 12 && digits.startsWith("15", area))
    digits = digits.slice(0, area) + digits.slice(area + 2);
  return /^[1-3]\d{9}$/.test(digits) ? digits : null;
}

/** Reads the free-text phone of an agent. With several numbers it uses the first complete one. */
export function contactPhone(value: string | null | undefined): ContactPhone | null {
  const text = value?.trim() ?? "";
  const digits = text.replace(/\D/g, "");
  if (digits.length < 6) return null;
  const number = [text, ...text.split(/[/;,]|\s[yo-]\s/i)]
    .map(nationalNumber)
    .find((item) => item !== null);
  if (!number)
    return { label: text, call: digits.length <= 10 ? `tel:${digits}` : null, whatsapp: null };
  const area = areaLength(number);
  return {
    label: `${number.slice(0, area)} ${number.slice(area)}`,
    call: `tel:0${number}`,
    whatsapp: `https://wa.me/549${number}`,
  };
}
