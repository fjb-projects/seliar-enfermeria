import { describe, expect, it } from "vitest";
import { filterPostas, parseCoordinatePair, postaNumber, sortPostas } from "./efa-base-location";

describe("parseCoordinatePair", () => {
  it("splits a pair copied from Google Maps", () => {
    expect(parseCoordinatePair("-31.633866, -60.7176602")).toEqual({
      latitude: "-31.633866",
      longitude: "-60.7176602",
    });
  });

  it("ignores a trailing zoom value from a Maps URL", () => {
    expect(parseCoordinatePair("-31.633866, -60.7176602,110")).toEqual({
      latitude: "-31.633866",
      longitude: "-60.7176602",
    });
  });

  it("returns null for a single coordinate", () => {
    expect(parseCoordinatePair("-31.633866")).toBeNull();
    expect(parseCoordinatePair("-31,633866")).toBeNull();
  });
});

const posta = (name: string, address: string | null = null) => ({
  id: name,
  name,
  address,
  latitude: null,
  longitude: null,
});

describe("sortPostas", () => {
  it("orders mobile units by their number, not as text", () => {
    const names = ["Móvil 15", "Móvil 1", "Móvil 12", "Móvil 2", "Móvil 11"].map((n) => posta(n));
    expect(sortPostas(names).map((p) => p.name)).toEqual([
      "Móvil 1",
      "Móvil 2",
      "Móvil 11",
      "Móvil 12",
      "Móvil 15",
    ]);
  });
});

describe("filterPostas", () => {
  const all = [posta("Móvil 1", "Pte Perón y Obispo Gelabert"), posta("Móvil 12", "Aeropuerto")];

  it("matches the name or the address, ignoring case and accents", () => {
    expect(filterPostas(all, "movil 12").map((p) => p.name)).toEqual(["Móvil 12"]);
    expect(filterPostas(all, "PERON").map((p) => p.name)).toEqual(["Móvil 1"]);
  });

  it("returns every post for an empty query", () => {
    expect(filterPostas(all, "  ")).toEqual(all);
  });
});

describe("postaNumber", () => {
  it("extracts the unit number shown in the marker", () => {
    expect(postaNumber("Móvil 15")).toBe("15");
    expect(postaNumber("Cemafe")).toBeNull();
  });
});
