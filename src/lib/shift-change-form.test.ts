import { describe, expect, it } from "vitest";
import {
  EMPTY_SHIFT_CHANGE,
  shiftChangeErrors,
  shiftChangeRejectionMessage,
} from "./shift-change-form";

const today = new Date(2026, 11, 22, 12);
const ana = { id: "ana", name: "Ana", hasProfileEmail: true };
const luis = { id: "luis", name: "Luis", hasProfileEmail: false };
const draft = {
  ...EMPTY_SHIFT_CHANGE,
  requesterStaffId: "ana",
  counterpartStaffId: "luis",
  requesterMobile: "Móvil 1",
  counterpartMobile: "Móvil 2",
  guardDate: "2026-12-22",
  returnDate: "2026-12-30",
};

describe("shift change form", () => {
  it("accepts a counterpart without a registered email", () => {
    expect(shiftChangeErrors(draft, ana, luis, today)).toEqual({});
  });
  it("asks for the requester's email only when the profile has none", () => {
    expect(shiftChangeErrors(draft, luis, ana, today)).toHaveProperty("requesterEmail");
    expect(
      shiftChangeErrors({ ...draft, requesterEmail: "l@example.org" }, luis, ana, today),
    ).toEqual({});
  });
  it.each(["ana.@gmail.com", "ana,p@gmail.com", "josé@example.com"])(
    "rejects %s, which the send step would refuse",
    (requesterEmail) => {
      expect(shiftChangeErrors({ ...draft, requesterEmail }, luis, ana, today)).toHaveProperty(
        "requesterEmail",
      );
    },
  );
  it("needs two different times for a partial change", () => {
    const partial = { ...draft, coverage: "partial" as const };
    expect(Object.keys(shiftChangeErrors(partial, ana, luis, today))).toEqual([
      "partialStart",
      "partialEnd",
    ]);
    const same = { ...partial, partialStart: "08:00", partialEnd: "08:00" };
    expect(Object.keys(shiftChangeErrors(same, ana, luis, today))).toEqual(["partialEnd"]);
    expect(shiftChangeErrors({ ...same, partialEnd: "06:00" }, ana, luis, today)).toEqual({});
  });
  it("rejects a past guard and the same agent twice", () => {
    expect(
      shiftChangeErrors({ ...draft, guardDate: "2026-12-21" }, ana, luis, today),
    ).toHaveProperty("guardDate");
    expect(shiftChangeErrors(draft, ana, ana, today)).toHaveProperty("counterpartStaffId");
  });
  it("separates fixable rejections from uncertain failures", () => {
    expect(
      shiftChangeRejectionMessage(new Error("No se pudo identificar a la contraparte.")),
    ).toContain("contraparte");
    expect(shiftChangeRejectionMessage(new Error("fetch failed"))).toBeNull();
  });
});
