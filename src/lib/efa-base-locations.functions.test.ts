import { describe, expect, it, vi } from "vitest";
import { currentAccessSession } from "./auth.functions";
import {
  getEfaBaseLocation,
  listPublicPostas,
  saveEfaBaseLocation,
} from "./efa-base-locations.functions";
import { readLocation, saveLocation } from "./efa-base-locations.server";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (value: unknown) => value;
    return {
      validator(validator: typeof validate) {
        validate = validator;
        return this;
      },
      handler(handler: (params: { data: unknown }) => unknown) {
        return async (options?: { data: unknown }) => handler({ data: validate(options?.data) });
      },
    };
  },
  createServerOnlyFn: <T>(fn: T) => fn,
}));
vi.mock("./auth.functions", () => ({ currentAccessSession: vi.fn() }));
vi.mock("./efa-base-locations.server", () => ({
  readLocation: vi.fn(),
  saveLocation: vi.fn(),
  listPublishedLocations: vi.fn().mockResolvedValue([]),
}));

const baseId = "6bbf07e3-40c2-41ea-b6d4-b315f7822e9a";
const addressOnly = {
  baseId,
  expectedLocationVersion: 0,
  address: "  Calle de prueba 123  ",
  latitude: null,
  longitude: null,
  published: true,
};
const admin = {
  userId: "admin",
  expiresAt: new Date("2099-01-01"),
  isActive: true,
  roles: ["admin"] as const,
};

describe("EFA base locations", () => {
  it("requires an administrator for reading or writing a draft, but not for the public list", async () => {
    vi.mocked(currentAccessSession).mockResolvedValue({ ...admin, roles: ["efa"] });

    await expect(getEfaBaseLocation({ data: { baseId } })).rejects.toThrow("administración");
    await expect(saveEfaBaseLocation({ data: addressOnly })).rejects.toThrow("administración");
    expect(readLocation).not.toHaveBeenCalled();
    expect(saveLocation).not.toHaveBeenCalled();
    expect(await listPublicPostas()).toEqual([]);
  });

  it("trims the address and permits publishing it without inventing coordinates", async () => {
    vi.mocked(currentAccessSession).mockResolvedValue(admin);
    await saveEfaBaseLocation({ data: addressOnly });
    expect(saveLocation).toHaveBeenCalledWith({ ...addressOnly, address: "Calle de prueba 123" });
  });

  it("rejects incomplete or out-of-range coordinates and an empty publication before persisting", async () => {
    vi.mocked(currentAccessSession).mockResolvedValue(admin);
    for (const data of [
      { ...addressOnly, latitude: -31.6 },
      { ...addressOnly, latitude: -91, longitude: -60.7 },
      { ...addressOnly, latitude: -31.6, longitude: -181 },
      { ...addressOnly, address: null },
    ]) {
      await expect(saveEfaBaseLocation({ data })).rejects.toThrow();
    }
    expect(saveLocation).not.toHaveBeenCalled();
  });
});
