import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.union([z.literal(""), z.string().regex(/^\d{2}:\d{2}$/)]);
const mobile = z.string().trim().min(1).max(300);

export const publicShiftChangeRequestSchema = z
  .object({
    clientOperationId: z.string().uuid(),
    requesterStaffId: z.string().uuid(),
    requesterMobile: mobile,
    requesterEmail: z.string().trim().max(255).default(""),
    counterpartStaffId: z.string().uuid(),
    counterpartMobile: mobile,
    coverage: z.enum(["complete", "partial"]),
    guardDate: date,
    returnDate: date,
    partialStart: time.default(""),
    partialEnd: time.default(""),
    note: z.string().trim().max(1000).default(""),
  })
  .strict();

export const submitPublicShiftChangeRequest = createServerFn({ method: "POST" })
  .validator((data: unknown) => publicShiftChangeRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const { publicShiftChangeRequests } = await import("./shift-change.server.db");
    return publicShiftChangeRequests.submit(data);
  });
