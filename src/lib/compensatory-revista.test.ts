import { describe, expect, it } from "vitest";
import {
  DEFAULT_EXCLUDED_REVISTA,
  isAlwaysExported,
  revistaGroups,
  revistaKey,
} from "./compensatory-revista";

describe("situación de revista groups", () => {
  it("maps the roster variants to planta, interino and reemplazante", () => {
    for (const value of [
      "TITULAR",
      "TITULAR  COM SERVICIO",
      "TITULAR/ DEPOSITO",
      "Planta permanente",
    ])
      expect(revistaKey(value)).toBe("planta");
    for (const value of ["INTERINO", "interina"]) expect(revistaKey(value)).toBe("interino");
  });

  it("tells a reemplazante holding an E. position apart from a bare one", () => {
    for (const value of [
      "REEMPLAZANTE E.86",
      "REEMPLAZO C E.169",
      "REEMPLAZO E.70",
      "Reemplazante E 97",
    ])
      expect(revistaKey(value)).toBe("reemplazante-cargo");
    for (const value of ["REEMPLAZANTE", "Reemplazo", "REMPLAZANTE ", "REEMPLAZANTE CALAFORM"])
      expect(revistaKey(value)).toBe("reemplazante");
  });

  it("only fixes planta and interino; bare reemplazantes start excluded", () => {
    expect(isAlwaysExported("TITULAR")).toBe(true);
    expect(isAlwaysExported("INTERINO")).toBe(true);
    expect(isAlwaysExported("REEMPLAZO E.70")).toBe(false);
    expect(isAlwaysExported("REEMPLAZANTE")).toBe(false);
    expect(DEFAULT_EXCLUDED_REVISTA).toEqual(["reemplazante"]);
  });

  it("keeps unknown values apart and groups blank ones as missing", () => {
    expect(revistaKey("COM DE SERVICIO  120")).toBe("otra:com de servicio 120");
    expect(revistaKey("Com de servicio 120 ")).toBe("otra:com de servicio 120");
    for (const value of [null, undefined, "  "]) expect(revistaKey(value)).toBe("sin-dato");
  });

  it("lists every group with its agents and raw values, planta and interino always first", () => {
    const groups = revistaGroups([
      { employmentStatus: "REEMPLAZO E.94" },
      { employmentStatus: "TITULAR" },
      { employmentStatus: "REEMPLAZANTE E.86" },
      { employmentStatus: "COM DE SERVICIO  120" },
      { employmentStatus: "REEMPLAZANTE" },
      { employmentStatus: null },
    ]);
    expect(groups).toEqual([
      { key: "planta", label: "Planta", always: true, count: 1, values: ["TITULAR"] },
      { key: "interino", label: "Interino", always: true, count: 0, values: [] },
      {
        key: "reemplazante-cargo",
        label: "Reemplazante con E.",
        always: false,
        count: 2,
        values: ["REEMPLAZANTE E.86", "REEMPLAZO E.94"],
      },
      {
        key: "reemplazante",
        label: "Reemplazante sin E.",
        always: false,
        count: 1,
        values: ["REEMPLAZANTE"],
      },
      {
        key: "otra:com de servicio 120",
        label: "COM DE SERVICIO 120",
        always: false,
        count: 1,
        values: ["COM DE SERVICIO 120"],
      },
      {
        key: "sin-dato",
        label: "Sin situación de revista",
        always: false,
        count: 1,
        values: [],
      },
    ]);
  });
});
