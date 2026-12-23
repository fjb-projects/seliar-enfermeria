import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdministrator } from "./access";
import { currentAccessSession } from "./auth.functions";
import { isValidDate } from "./public-agents";
import { MAX_REPLACEMENT_MINUTES } from "./replacement-hours";

export type { ReplacementAgentView } from "./replacement-hours.server";

const id = z.string().uuid();
const text = z.string().trim().min(1).max(500);

export const replacementHoursSchemas = {
  agent: z.object({ staffId: id }).strict(),
  add: z
    .object({
      clientOperationId: id,
      staffId: id,
      kind: z.enum(["causal", "adjustment"]),
      date: z.string().refine(isValidDate, "Fecha inválida"),
      detail: text,
      minutes: z.number().int().min(-MAX_REPLACEMENT_MINUTES).max(MAX_REPLACEMENT_MINUTES),
    })
    .strict(),
  void: z.object({ id, reason: text }).strict(),
};

const getService = createServerOnlyFn(
  async () => (await import("./replacement-hours.server.db")).replacementHours,
);

async function adminId() {
  return requireAdministrator(await currentAccessSession()).userId;
}

export const getReplacementOverview = createServerFn({ method: "GET" }).handler(async () =>
  (await getService()).overview(await adminId()),
);

export const getAgentReplacementHours = createServerFn({ method: "GET" })
  .validator((data: unknown) => replacementHoursSchemas.agent.parse(data))
  .handler(async ({ data }) => (await getService()).agent(await adminId(), data));

export const addReplacementHours = createServerFn({ method: "POST" })
  .validator((data: unknown) => replacementHoursSchemas.add.parse(data))
  .handler(async ({ data }) => (await getService()).add(await adminId(), data));

export const voidReplacementHours = createServerFn({ method: "POST" })
  .validator((data: unknown) => replacementHoursSchemas.void.parse(data))
  .handler(async ({ data }) => (await getService()).void(await adminId(), data));
