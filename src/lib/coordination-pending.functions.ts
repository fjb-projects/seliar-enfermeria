import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { currentAccessSession } from "./auth.functions";

const getServer = createServerOnlyFn(async () => ({
  ...(await import("./coordination-pending.server")),
  ...(await import("./coordination-pending.server.db")),
}));

export const getPendingDecisions = createServerFn({ method: "GET" }).handler(async () => {
  const { readPendingDecisions, countPendingDecisions } = await getServer();
  return readPendingDecisions(await currentAccessSession(), countPendingDecisions);
});
