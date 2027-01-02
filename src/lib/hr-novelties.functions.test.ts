import { describe, expect, it, vi } from "vitest";

vi.mock("./auth.functions", () => ({ currentAccessSession: vi.fn() }));

import { hrNoveltiesSchemas } from "./hr-novelties.functions";

const id = "11111111-1111-4111-8111-111111111111";
const novelty = {
  clientOperationId: id,
  edit: null,
  staffId: id,
  motiveKey: "63j",
  startDate: "2026-12-28",
  endDate: null,
  note: "  ",
  presentFrom: null,
  inReport: true,
};

describe("HR novelty requests", () => {
  it("cleans empty texts", () => {
    expect(hrNoveltiesSchemas.save.parse(novelty).note).toBeNull();
    expect(
      hrNoveltiesSchemas.motive.parse({ name: " Comisión ", article: "", clause: null }),
    ).toEqual({ name: "Comisión", article: null, clause: null });
  });
  it("refuses impossible dates and unknown fields", () => {
    expect(() => hrNoveltiesSchemas.save.parse({ ...novelty, startDate: "2026-02-30" })).toThrow();
    expect(() =>
      hrNoveltiesSchemas.save.parse({ ...novelty, presentFrom: "2027-02-30" }),
    ).toThrow();
    expect(() => hrNoveltiesSchemas.save.parse({ ...novelty, reportId: id })).toThrow();
    expect(() => hrNoveltiesSchemas.void.parse({ id, version: 1, reason: " " })).toThrow();
  });
});
