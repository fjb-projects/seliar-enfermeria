import { describe, expect, it } from "vitest";
import { dniCorrection } from "./dni";

const staff = [
  { id: "ana", dni: "12345678", name: "Ana Pérez" },
  { id: "luis", dni: "87654321", name: "Luis Gómez" },
];
const ana = staff[0]!;

describe("dniCorrection", () => {
  it("returns nothing when the DNI is the same, however it is written", () => {
    expect(dniCorrection("12.345.678", ana, staff)).toBeNull();
  });
  it("returns the canonical value when it changes", () => {
    expect(dniCorrection(" 23.456.789 ", ana, staff)).toBe("23456789");
  });
  it("names the agent who already has that DNI", () => {
    expect(() => dniCorrection("87654321", ana, staff)).toThrow("Luis Gómez");
  });
  it.each(["", "123456", "123456789", "1234567A"])("rejects %j", (value) => {
    expect(() => dniCorrection(value, ana, staff)).toThrow("DNI");
  });
});
