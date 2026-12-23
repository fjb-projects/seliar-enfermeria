import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdministrator } from "./access";
import { currentAccessSession } from "./auth.functions";
import { compensatoryNotificationSchemas } from "./compensatory-notification.functions";
import { addCompensatoryRequestEmailSchema } from "./compensatory-request-email.functions";

const resolution = {
  requestId: z.string().uuid(),
  expectedVersion: z.number().int().positive(),
  reason: z.string().trim().min(1).max(1000),
  clientOperationId: z.string().uuid(),
};
export const shiftChangeSchemas = {
  decide: z.object({ ...resolution, decision: z.enum(["approve", "reject"]) }).strict(),
  cancel: z.object(resolution).strict(),
};

const getServer = createServerOnlyFn(async () => import("./shift-change.server.db"));
async function adminId() {
  return requireAdministrator(await currentAccessSession()).userId;
}

export const getShiftChangeWorkspace = createServerFn({ method: "GET" }).handler(async () => {
  const actorId = await adminId();
  return (await getServer()).shiftChangeLifecycle.getWorkspace(actorId);
});

export const decideShiftChangeRequest = createServerFn({ method: "POST" })
  .validator((data: unknown) => shiftChangeSchemas.decide.parse(data))
  .handler(async ({ data }) => {
    const actorId = await adminId();
    return (await getServer()).shiftChangeLifecycle.decide(actorId, data);
  });

export const cancelShiftChangeRequest = createServerFn({ method: "POST" })
  .validator((data: unknown) => shiftChangeSchemas.cancel.parse(data))
  .handler(async ({ data }) => {
    const actorId = await adminId();
    return (await getServer()).shiftChangeLifecycle.cancel(actorId, data);
  });

export const listShiftChangeNotifications = createServerFn({ method: "GET" })
  .validator((data: unknown) => compensatoryNotificationSchemas.list.parse(data))
  .handler(async ({ data }) => {
    const actorId = await adminId();
    return (await getServer()).shiftChangeNotifications.listCompensatoryNotifications(
      actorId,
      data.requestId,
    );
  });

export const reviewAndSendShiftChangeNotification = createServerFn({ method: "POST" })
  .validator((data: unknown) => compensatoryNotificationSchemas.reviewAndSend.parse(data))
  .handler(async ({ data }) => {
    const actorId = await adminId();
    const server = await getServer();
    const { dispatchConfiguration } = await import("./compensatory-notification.server.db");
    return server.shiftChangeNotifications.reviewAndSendCompensatoryNotification(actorId, data, {
      configuration: dispatchConfiguration(),
      send: server.sendReviewedShiftChangeEmail,
    });
  });

export const addShiftChangeRequestEmailToProfile = createServerFn({ method: "POST" })
  .validator((data: unknown) => addCompensatoryRequestEmailSchema.parse(data))
  .handler(async ({ data }) => {
    const actorId = await adminId();
    return (await getServer()).shiftChangeRequestEmail.addRequestEmailToProfile(actorId, data);
  });
