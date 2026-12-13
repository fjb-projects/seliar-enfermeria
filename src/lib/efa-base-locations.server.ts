import { and, asc, eq, sql } from "drizzle-orm";
import { getDatabase } from "@/db/index.server";
import { efaBase } from "@/db/schema";
import type { BaseLocationInput, PublicPosta } from "./efa-base-location";

const locationFields = {
  address: efaBase.address,
  latitude: efaBase.latitude,
  longitude: efaBase.longitude,
};
const editableFields = {
  ...locationFields,
  published: efaBase.locationPublished,
  locationVersion: efaBase.locationVersion,
};

export async function listPublishedLocations(): Promise<PublicPosta[]> {
  return getDatabase()
    .select({ id: efaBase.id, name: efaBase.name, ...locationFields })
    .from(efaBase)
    .where(and(eq(efaBase.isActive, true), eq(efaBase.locationPublished, true)))
    .orderBy(asc(efaBase.name), asc(efaBase.id));
}

export async function readLocation(baseId: string) {
  const [location] = await getDatabase()
    .select(editableFields)
    .from(efaBase)
    .where(eq(efaBase.id, baseId));
  if (!location) throw new Error("No se encontró la base institucional.");
  return location;
}

export async function saveLocation(input: BaseLocationInput) {
  const [location] = await getDatabase()
    .update(efaBase)
    .set({
      address: input.address,
      latitude: input.latitude,
      longitude: input.longitude,
      locationPublished: input.published,
      locationVersion: sql`${efaBase.locationVersion} + 1`,
    })
    .where(
      and(eq(efaBase.id, input.baseId), eq(efaBase.locationVersion, input.expectedLocationVersion)),
    )
    .returning(editableFields);
  if (!location) throw new Error("La ubicación cambió; vuelve a abrir el formulario.");
  return location;
}
