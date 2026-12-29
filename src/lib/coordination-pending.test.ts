import { describe, expect, it, vi } from "vitest";
import { announcePendingDecisionsChanged, onPendingDecisionsChanged } from "./coordination-pending";
import { readPendingDecisions } from "./coordination-pending.server";

const session = (roles: ("admin" | "efa")[]) => ({
  userId: "user-one",
  expiresAt: new Date("2999-01-01T00:00:00Z"),
  isActive: true,
  roles,
});

describe("pending decision counts", () => {
  it("returns the counts to an administrator", async () => {
    const counts = { compensatorios: 5, "cambios-guardia": 2 };

    await expect(readPendingDecisions(session(["admin"]), async () => counts)).resolves.toEqual(
      counts,
    );
  });

  it("rejects anyone else before counting", async () => {
    const count = vi.fn();

    await expect(readPendingDecisions(session(["efa"]), count)).rejects.toThrow(
      "Se requiere administración",
    );
    await expect(readPendingDecisions(null, count)).rejects.toThrow("No hay una sesión activa");
    expect(count).not.toHaveBeenCalled();
  });

  it("tells subscribers that the queues changed until they unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = onPendingDecisionsChanged(listener);

    announcePendingDecisionsChanged();
    unsubscribe();
    announcePendingDecisionsChanged();

    expect(listener).toHaveBeenCalledTimes(1);
  });
});
