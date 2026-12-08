import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { z } from "zod";
import { currentAccessSession } from "./auth.functions";
import { requireAdministrator } from "./access";

export type { StaffAccountLink } from "./staff-account-link.server";

export const staffAccountLinkSchema = z
  .object({ staffId: z.string().uuid(), userId: z.string().min(1).max(128) })
  .strict();

const getService = createServerOnlyFn(async () => {
  const { staffAccountLinks } = await import("./staff-account-link.server");
  return staffAccountLinks;
});

async function adminId() {
  return requireAdministrator(await currentAccessSession()).userId;
}

export const listStaffAccountLinks = createServerFn({ method: "GET" }).handler(async () =>
  (await getService()).list(await adminId()),
);

export const linkStaffAccount = createServerFn({ method: "POST" })
  .validator((data: unknown) => staffAccountLinkSchema.parse(data))
  .handler(async ({ data }) => (await getService()).link(await adminId(), data));

export const unlinkStaffAccount = createServerFn({ method: "POST" })
  .validator((data: unknown) => staffAccountLinkSchema.parse(data))
  .handler(async ({ data }) => (await getService()).unlink(await adminId(), data));
