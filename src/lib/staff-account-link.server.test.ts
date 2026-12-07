import { describe, expect, it, vi } from "vitest";

vi.mock("../db/index.server", () => ({ getDatabase: vi.fn() }));

import {
  createStaffAccountLinkService,
  type StaffAccountLinkStore,
} from "./staff-account-link.server";

function setup() {
  const links: { staffId: string; userId: string }[] = [];
  const audit: { staffId: string; userId: string; action: string; actorUserId: string }[] = [];
  const store: StaffAccountLinkStore = {
    transaction: async (work) =>
      work({
        isAdministrator: async (userId) => userId === "admin",
        lock: async () => {},
        staffExists: async (staffId) => staffId.startsWith("staff"),
        accountExists: async (userId) => userId.startsWith("user"),
        listLinks: async () => [...links],
        insertLink: async ({ staffId, userId }) => {
          links.push({ staffId, userId });
        },
        deleteLink: async (staffId) => {
          links.splice(
            links.findIndex((link) => link.staffId === staffId),
            1,
          );
        },
        appendAudit: async (entry) => {
          audit.push(entry);
        },
      }),
  };
  return { service: createStaffAccountLinkService(store), links, audit };
}

describe("staff account links", () => {
  it("rejects anyone who is not a current administrator", async () => {
    const { service, links } = setup();
    await expect(service.list("nurse")).rejects.toThrow("administración");
    await expect(service.link("nurse", { staffId: "staff-1", userId: "user-1" })).rejects.toThrow(
      "administración",
    );
    await expect(service.unlink("nurse", { staffId: "staff-1", userId: "user-1" })).rejects.toThrow(
      "administración",
    );
    expect(links).toEqual([]);
  });

  it("links one account to one agent and audits it once", async () => {
    const { service, links, audit } = setup();
    await service.link("admin", { staffId: "staff-1", userId: "user-1" });
    await service.link("admin", { staffId: "staff-1", userId: "user-1" });
    expect(links).toEqual([{ staffId: "staff-1", userId: "user-1" }]);
    expect(audit).toEqual([
      { staffId: "staff-1", userId: "user-1", action: "linked", actorUserId: "admin" },
    ]);
    expect(await service.list("admin")).toEqual(links);
  });

  it("never shares an account or an agent between two links", async () => {
    const { service, links } = setup();
    await service.link("admin", { staffId: "staff-1", userId: "user-1" });
    await expect(service.link("admin", { staffId: "staff-1", userId: "user-2" })).rejects.toThrow(
      "ya tiene una cuenta",
    );
    await expect(service.link("admin", { staffId: "staff-2", userId: "user-1" })).rejects.toThrow(
      "otro agente",
    );
    expect(links).toHaveLength(1);
  });

  it("requires an existing agent and a platform account", async () => {
    const { service } = setup();
    await expect(service.link("admin", { staffId: "nobody", userId: "user-1" })).rejects.toThrow(
      "agente",
    );
    await expect(service.link("admin", { staffId: "staff-1", userId: "system" })).rejects.toThrow(
      "cuenta",
    );
  });

  it("unlinks only the pair the administrator saw", async () => {
    const { service, links, audit } = setup();
    await service.link("admin", { staffId: "staff-1", userId: "user-1" });
    await expect(service.unlink("admin", { staffId: "staff-1", userId: "user-2" })).rejects.toThrow(
      "cambió",
    );
    await service.unlink("admin", { staffId: "staff-1", userId: "user-1" });
    expect(links).toEqual([]);
    expect(audit.at(-1)).toMatchObject({ action: "unlinked", userId: "user-1" });
  });
});
