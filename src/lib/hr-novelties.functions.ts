import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdministrator } from "./access";
import { currentAccessSession } from "./auth.functions";
import { isValidDate } from "./public-agents";

export type { HrWorkspace } from "./hr-novelties.server";

const id = z.string().uuid();
const date = z.string().refine(isValidDate, "Fecha inválida");
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => value || null);

export const hrNoveltiesSchemas = {
  workspace: z.object({ reportLimit: z.number().int().min(1).max(1000) }).strict(),
  staff: z.object({ staffId: id }).strict(),
  motive: z
    .object({
      name: z.string().trim().min(1, "Escribe el nombre del motivo.").max(120),
      article: optional(10),
      clause: optional(5),
    })
    .strict(),
  save: z
    .object({
      clientOperationId: id,
      edit: z.object({ id, version: z.number().int().positive() }).strict().nullable(),
      staffId: id,
      motiveKey: z.string().min(1).max(60),
      startDate: date,
      endDate: date.nullable(),
      note: optional(300),
    })
    .strict(),
  void: z
    .object({ id, version: z.number().int().positive(), reason: z.string().trim().min(1).max(300) })
    .strict(),
  download: z.object({ date, responsible: z.string().trim().min(1).max(120) }).strict(),
  send: z.object({ date, downloadId: id }).strict(),
  reopen: z.object({ date }).strict(),
};

const getService = createServerOnlyFn(
  async () => (await import("./hr-novelties.server.db")).hrNovelties,
);

async function adminId() {
  return requireAdministrator(await currentAccessSession()).userId;
}

export const getHrWorkspace = createServerFn({ method: "GET" })
  .validator((data: unknown) => hrNoveltiesSchemas.workspace.parse(data))
  .handler(async ({ data }) => (await getService()).workspace(await adminId(), data));

export const getStaffHrNovelties = createServerFn({ method: "GET" })
  .validator((data: unknown) => hrNoveltiesSchemas.staff.parse(data))
  .handler(async ({ data }) => (await getService()).staff(await adminId(), data));

export const listHrMotives = createServerFn({ method: "GET" }).handler(async () =>
  (await getService()).motives(await adminId()),
);

export const addHrMotive = createServerFn({ method: "POST" })
  .validator((data: unknown) => hrNoveltiesSchemas.motive.parse(data))
  .handler(async ({ data }) => (await getService()).addMotive(await adminId(), data));

export const saveHrNovelty = createServerFn({ method: "POST" })
  .validator((data: unknown) => hrNoveltiesSchemas.save.parse(data))
  .handler(async ({ data }) => (await getService()).save(await adminId(), data));

export const voidHrNovelty = createServerFn({ method: "POST" })
  .validator((data: unknown) => hrNoveltiesSchemas.void.parse(data))
  .handler(async ({ data }) => (await getService()).void(await adminId(), data));

export const downloadHrReport = createServerFn({ method: "POST" })
  .validator((data: unknown) => hrNoveltiesSchemas.download.parse(data))
  .handler(async ({ data }) => (await getService()).download(await adminId(), data));

export const sendHrReport = createServerFn({ method: "POST" })
  .validator((data: unknown) => hrNoveltiesSchemas.send.parse(data))
  .handler(async ({ data }) => (await getService()).send(await adminId(), data));

export const reopenHrReport = createServerFn({ method: "POST" })
  .validator((data: unknown) => hrNoveltiesSchemas.reopen.parse(data))
  .handler(async ({ data }) => (await getService()).reopen(await adminId(), data));
