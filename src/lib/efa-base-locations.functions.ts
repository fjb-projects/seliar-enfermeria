import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdministrator } from "./access";
import { currentAccessSession } from "./auth.functions";
import { baseLocationInput } from "./efa-base-location";

const loadLocationService = createServerOnlyFn(() => import("./efa-base-locations.server"));

/** Logs the real cause on the server, because the client only shows a generic message. */
async function locationService() {
  const service = await loadLocationService();
  const logged =
    <A extends unknown[], R>(name: string, run: (...args: A) => Promise<R>) =>
    async (...args: A) => {
      try {
        return await run(...args);
      } catch (error) {
        console.error(`[efa-base-locations] ${name} failed`, error);
        throw error;
      }
    };
  return {
    listPublishedLocations: logged("listPublishedLocations", service.listPublishedLocations),
    readLocation: logged("readLocation", service.readLocation),
    saveLocation: logged("saveLocation", service.saveLocation),
  };
}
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
