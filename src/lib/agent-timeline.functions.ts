import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdministrator } from "./access";
import { currentAccessSession } from "./auth.functions";

const readTimeline = createServerOnlyFn(
  async () => (await import("./agent-timeline.server")).readAgentTimeline,
);

export const getAgentTimeline = createServerFn({ method: "GET" })
  .validator((data: unknown) =>
    z
      .object({ staffId: z.string().uuid(), limit: z.number().int().min(1).max(1000) })
      .strict()
      .parse(data),
  )
  .handler(async ({ data }) => {
    requireAdministrator(await currentAccessSession());
    return (await readTimeline())(data);
  });
