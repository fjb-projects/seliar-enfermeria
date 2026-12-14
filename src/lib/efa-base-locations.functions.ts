import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdministrator } from "./access";
import { currentAccessSession } from "./auth.functions";
import { baseLocationInput } from "./efa-base-location";

const locationService = createServerOnlyFn(() => import("./efa-base-locations.server"));
const readLocationInput = z.object({ baseId: z.string().uuid() }).strict();

export const listPublicPostas = createServerFn({ method: "GET" }).handler(async () =>
  (await locationService()).listPublishedLocations(),
);

export const getEfaBaseLocation = createServerFn({ method: "GET" })
  .validator((data: unknown) => readLocationInput.parse(data))
  .handler(async ({ data }) => {
    requireAdministrator(await currentAccessSession());
    return (await locationService()).readLocation(data.baseId);
  });

export const saveEfaBaseLocation = createServerFn({ method: "POST" })
  .validator((data: unknown) => baseLocationInput.parse(data))
  .handler(async ({ data }) => {
    requireAdministrator(await currentAccessSession());
    return (await locationService()).saveLocation(data);
  });
