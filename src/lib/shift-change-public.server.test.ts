import { describe, expect, it } from "vitest";
import {
  createPublicShiftChangeService,
  type NewShiftChangeRequest,
  type PublicShiftChangeInput,
} from "./shift-change-public.server";

const ana = "00000000-0000-4000-8000-000000000001";
const luis = "00000000-0000-4000-8000-000000000002";
const agent = (id: string, name: string, email: string | null, extra = {}) => ({
  id,
  name,
  email,
  isActive: true,
  operationalRole: "Movil",
  operationalStatus: "SI",
  ...extra,
});
const input: PublicShiftChangeInput = {
  clientOperationId: "c0c7b62f-0879-4b0b-8fc2-e983f4713ea3",
  requesterStaffId: ana,
  requesterMobile: "Móvil 1",
  requesterEmail: "ana@example.org",
  counterpartStaffId: luis,
  counterpartMobile: "Móvil 2",
  coverage: "complete",
  guardDate: "2026-12-24",
  returnDate: "2026-12-30",
  partialStart: "",
  partialEnd: "",
  note: "",
};

function setup(staff = [agent(ana, "Ana Pérez", null), agent(luis, "Luis Gómez", null)]) {
  const stored: NewShiftChangeRequest[] = [];
  const service = createPublicShiftChangeService({
    transaction: (work) =>
      work({
        listActiveStaff: async () => staff.filter((item) => item.isActive),
        serviceDay: async () => "2026-12-22",
        lockOperation: async () => {},
        findOperation: async (id) => stored.find((item) => item.clientOperationId === id) ?? null,
        insertRequest: async (request) => void stored.push(request),
      }),
  });
  return { service, stored };
}

describe("public shift change intake", () => {
  it("stores both agents by identity and never needs the counterpart's email", async () => {
    const { service, stored } = setup();
    expect(await service.submit(input)).toEqual({ state: "submitted" });
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      requesterName: "Ana Pérez",
      requesterEmail: "ana@example.org",
      counterpartName: "Luis Gómez",
      partialStart: null,
      partialEnd: null,
      note: null,
    });
    expect(Object.keys(stored[0]!)).not.toContain("counterpartEmail");
  });

  it("uses the profile email over whatever the form sent", async () => {
    const { service, stored } = setup([
      agent(ana, "Ana Pérez", "ficha@example.org"),
      agent(luis, "Luis Gómez", null),
    ]);
    await service.submit({ ...input, requesterEmail: "otro@example.org" });
    expect(stored[0]!.requesterEmail).toBe("ficha@example.org");
  });

  it("requires the requester's email only when the profile has none", async () => {
    const { service, stored } = setup();
    await expect(service.submit({ ...input, requesterEmail: "" })).rejects.toThrow("correo");
    expect(stored).toHaveLength(0);
  });

  it("replays the same operation once and rejects its reuse with other data", async () => {
    const { service, stored } = setup();
    await service.submit(input);
    await service.submit(input);
    expect(stored).toHaveLength(1);
    await expect(service.submit({ ...input, note: "otra" })).rejects.toThrow("ya fue usado");
  });

  it("keeps the times of a partial change and drops stray ones from a complete change", async () => {
    const { service, stored } = setup();
    const times = { partialStart: "20:00", partialEnd: "02:00" };
    await service.submit({ ...input, ...times, coverage: "partial" });
    await service.submit({
      ...input,
      ...times,
      clientOperationId: "c0c7b62f-0879-4b0b-8fc2-e983f4713ea4",
    });
    expect(stored[0]).toMatchObject(times);
    expect(stored[1]).toMatchObject({ partialStart: null, partialEnd: null });
  });

  it.each([
    ["same agent", { counterpartStaffId: ana }, "distintos"],
    ["past guard", { guardDate: "2026-12-21" }, "fecha pasada"],
    ["impossible date", { returnDate: "2026-02-30" }, "devolución"],
    ["partial without times", { coverage: "partial" as const }, "horario"],
    [
      "partial with an invalid time",
      { coverage: "partial" as const, partialStart: "25:00", partialEnd: "10:00" },
      "horario",
    ],
  ])("rejects %s", async (_name, change, message) => {
    const { service, stored } = setup();
    await expect(service.submit({ ...input, ...change })).rejects.toThrow(message);
    expect(stored).toHaveLength(0);
  });

  it.each([
    ["inactive", { isActive: false }],
    ["not operational", { operationalStatus: "NO" }],
    ["not on a mobile unit", { operationalRole: "Administrativo" }],
  ])("rejects a counterpart who is %s", async (_name, extra) => {
    const { service } = setup([
      agent(ana, "Ana Pérez", null),
      agent(luis, "Luis Gómez", null, extra),
    ]);
    await expect(service.submit(input)).rejects.toThrow("contraparte");
  });

  it("rejects an agent whose official name is repeated", async () => {
    const { service } = setup([
      agent(ana, "Ana Pérez", null),
      agent(luis, "Luis Gómez", null),
      agent("00000000-0000-4000-8000-000000000003", "ana  pérez", null),
    ]);
    await expect(service.submit(input)).rejects.toThrow("quien solicita");
  });
});
