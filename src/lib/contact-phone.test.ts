import { describe, expect, it } from "vitest";
import { contactPhone } from "./contact-phone";

describe("contactPhone", () => {
  it.each([
    "3425550123",
    "342 555-0123",
    "0342 555-0123",
    "0342-15-5550123",
    "342 15 555 0123",
    "+54 9 342 555 0123",
    "+54 342 555 0123",
    "0054 9 342 5550123",
    "0342/5550123",
  ])("reads %s as the same number", (value) => {
    expect(contactPhone(value)).toEqual({
      label: "342 5550123",
      call: "tel:03425550123",
      whatsapp: "https://wa.me/5493425550123",
    });
  });

  it("knows two and four digit area codes", () => {
    expect(contactPhone("011 15 5555-0123")?.whatsapp).toBe("https://wa.me/5491155550123");
    expect(contactPhone("03492 15 550123")?.whatsapp).toBe("https://wa.me/5493492550123");
    expect(contactPhone("3492550123")?.label).toBe("3492 550123");
  });

  it("uses the first number when several are stored", () => {
    expect(contactPhone("3425550123 / 3415550199")?.label).toBe("342 5550123");
    expect(contactPhone("342 5550123 y 341 5550199")?.label).toBe("342 5550123");
  });

  it("never guesses the area code, so it offers no WhatsApp", () => {
    expect(contactPhone("555-0123")).toEqual({
      label: "555-0123",
      call: "tel:5550123",
      whatsapp: null,
    });
    expect(contactPhone("15 5550123")?.whatsapp).toBeNull();
  });

  it("only offers to copy what it cannot read as a number", () => {
    expect(contactPhone("342 5550123 int 2045")).toEqual({
      label: "342 5550123 int 2045",
      call: null,
      whatsapp: null,
    });
  });

  it.each([null, undefined, "", "  ", "-", "No tiene"])("ignores %s", (value) => {
    expect(contactPhone(value)).toBeNull();
  });
});
