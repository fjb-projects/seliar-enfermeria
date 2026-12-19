import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdministrator } from "./access";
import { currentAccessSession } from "./auth.functions";

const id = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
const minute = z.number().int().min(0).max(4320).nullable();
const version = z.number().int().min(1);
const operation = { clientOperationId: id };
const entries = z
  .array(
    z
      .object({
        staffId: id,
        kind: z.enum(["guard", "floating", "leave", "compensatory"]),
        unit: z.string().trim().max(40).nullable(),
        startMinute: minute,
        endMinute: minute,
        note: z.string().trim().max(300).nullable(),
      })
      .strict(),
  )
  .min(1)
  .max(200);

export const dailyRosterSchemas = {
  day: z.object({ date }).strict(),
  month: z
    .object({
      year: z.number().int().min(2026).max(2100),
      month: z.number().int().min(1).max(12),
    })
    .strict(),
  plan: z.object({ ...operation, date, expectedVersion: version.nullable(), entries }).strict(),
  confirm: z
    .object({
      ...operation,
      date,
      expectedVersion: version,
      entries,
      reason: z.string().trim().max(500).nullable(),
    })
    .strict(),
  activity: z
    .object({
      ...operation,
      id: id.nullable(),
      expectedVersion: version.nullable(),
      staffId: id,
      date,
      kind: z.enum(["trip", "event"]),
      destinationId: id.nullable(),
      description: z.string().trim().max(120).nullable(),
      startMinute: minute,
      endMinute: minute,
    })
    .strict(),
  voidActivity: z
    .object({
      ...operation,
      id,
      expectedVersion: version,
      reason: z.string().trim().min(1).max(500),
    })
    .strict(),
  destination: z
    .object({
      ...operation,
      id: id.nullable(),
      expectedVersion: version.nullable(),
      name: z.string().trim().min(1).max(80),
      distanceKm: z.number().int().min(1).max(5000),
    })
    .strict(),
  holiday: z
    .object({
      ...operation,
      date,
      name: z.string().trim().min(1).max(120),
      kind: z.enum(["holiday", "non_working"]),
    })
    .strict(),
  removeHoliday: z.object({ ...operation, id }).strict(),
  closeMonth: z
    .object({
      ...operation,
      year: z.number().int().min(2027).max(9999),
      month: z.number().int().min(1).max(12),
      staffId: id,
      externalTakenMinutes: z.number().int().min(0).max(100_000),
      expectedGeneratedMinutes: z.number().int().min(0),
    })
    .strict(),
};

const getService = createServerOnlyFn(
  async () => (await import("./daily-roster.server.db")).dailyRosterService,
);

async function adminId() {
  return requireAdministrator(await currentAccessSession()).userId;
}

export const getRosterDay = createServerFn({ method: "GET" })
  .validator((data: unknown) => dailyRosterSchemas.day.parse(data))
  .handler(async ({ data }) => (await getService()).getDay(await adminId(), data));

export const getRosterMonth = createServerFn({ method: "GET" })
  .validator((data: unknown) => dailyRosterSchemas.month.parse(data))
  .handler(async ({ data }) => (await getService()).getMonth(await adminId(), data));

export const getRosterClosing = createServerFn({ method: "GET" })
  .validator((data: unknown) => dailyRosterSchemas.month.parse(data))
  .handler(async ({ data }) => (await getService()).getClosing(await adminId(), data));

export const closeRosterAgentMonth = createServerFn({ method: "POST" })
  .validator((data: unknown) => dailyRosterSchemas.closeMonth.parse(data))
  .handler(async ({ data }) => (await getService()).closeAgentMonth(await adminId(), data));

export const saveRosterPlan = createServerFn({ method: "POST" })
  .validator((data: unknown) => dailyRosterSchemas.plan.parse(data))
  .handler(async ({ data }) => (await getService()).savePlan(await adminId(), data));

export const confirmRosterDay = createServerFn({ method: "POST" })
  .validator((data: unknown) => dailyRosterSchemas.confirm.parse(data))
  .handler(async ({ data }) => (await getService()).confirmDay(await adminId(), data));

export const saveRosterActivity = createServerFn({ method: "POST" })
  .validator((data: unknown) => dailyRosterSchemas.activity.parse(data))
  .handler(async ({ data }) => (await getService()).saveActivity(await adminId(), data));

export const voidRosterActivity = createServerFn({ method: "POST" })
  .validator((data: unknown) => dailyRosterSchemas.voidActivity.parse(data))
  .handler(async ({ data }) => (await getService()).voidActivity(await adminId(), data));

export const saveTripDestination = createServerFn({ method: "POST" })
  .validator((data: unknown) => dailyRosterSchemas.destination.parse(data))
  .handler(async ({ data }) => (await getService()).saveDestination(await adminId(), data));

export const addCalendarHoliday = createServerFn({ method: "POST" })
  .validator((data: unknown) => dailyRosterSchemas.holiday.parse(data))
  .handler(async ({ data }) => (await getService()).addHoliday(await adminId(), data));

export const removeCalendarHoliday = createServerFn({ method: "POST" })
  .validator((data: unknown) => dailyRosterSchemas.removeHoliday.parse(data))
  .handler(async ({ data }) => (await getService()).removeHoliday(await adminId(), data));
