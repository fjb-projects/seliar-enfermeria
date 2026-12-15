import { z } from "zod";

export const baseLocationInput = z
  .object({
    baseId: z.string().uuid(),
    expectedLocationVersion: z.number().int().nonnegative(),
    address: z.string().trim().min(1).max(240).nullable(),
    latitude: z.number().finite().min(-90).max(90).nullable(),
    longitude: z.number().finite().min(-180).max(180).nullable(),
    published: z.boolean(),
  })
  .strict()
  .refine((value) => (value.latitude === null) === (value.longitude === null), {
    message: "Completa las dos coordenadas o déjalas vacías.",
  })
  .refine((value) => !value.published || value.address !== null || value.latitude !== null, {
    message: "Carga una dirección o un par de coordenadas antes de publicar.",
  });

export type BaseLocationInput = z.infer<typeof baseLocationInput>;
export type BaseLocationFields = Pick<BaseLocationInput, "address" | "latitude" | "longitude">;
export type PublicPosta = BaseLocationFields & { id: string; name: string };

const postaCollator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

/** Orders posts the way staff read them: "Móvil 2" before "Móvil 11". */
export function sortPostas<T extends Pick<PublicPosta, "name">>(posts: readonly T[]) {
  return [...posts].sort((a, b) => postaCollator.compare(a.name, b.name));
}

const searchable = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Keeps posts whose name or address contains the query, ignoring case and accents. */
export function filterPostas<T extends Pick<PublicPosta, "name" | "address">>(
  posts: readonly T[],
  query: string,
) {
  const needle = searchable(query);
  if (!needle) return [...posts];
  return posts.filter((post) => searchable(`${post.name} ${post.address ?? ""}`).includes(needle));
}

/** The unit number shown in a post's marker, when its name carries one. */
export function postaNumber(name: string) {
  return /\d+/.exec(name)?.[0] ?? null;
}

/** Splits a "lat, lng" pair as Google Maps copies it; a trailing zoom value is ignored. */
export function parseCoordinatePair(raw: string) {
  const match = /^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)(?:\s*,.*)?$/.exec(raw);
  return match ? { latitude: match[1]!, longitude: match[2]! } : null;
}

export function mapsDirectionsUrl(latitude: number | null, longitude: number | null) {
  if (
    latitude === null ||
    longitude === null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return null;
  }
  const query = new URLSearchParams({ api: "1", destination: `${latitude},${longitude}` });
  return `https://www.google.com/maps/dir/?${query}`;
}
