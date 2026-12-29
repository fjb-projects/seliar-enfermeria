import { describe, expect, it } from "vitest";
import {
  findCatalogMotive,
  HR_CATALOG,
  motiveReference,
  searchMotives,
} from "./hr-novelty-catalog";

const keys = (query: string) => searchMotives(HR_CATALOG, query).map(({ key }) => key);

describe("HR motive catalog", () => {
  it("has unique keys and explains every motive", () => {
    expect(new Set(HR_CATALOG.map(({ key }) => key)).size).toBe(HR_CATALOG.length);
    expect(HR_CATALOG.every(({ points }) => points.length > 0)).toBe(true);
  });
  it("leaves out the suspended and repealed articles", () => {
    expect(findCatalogMotive("53a")).toBeNull();
    expect(findCatalogMotive("56")).toBeNull();
  });
  it("writes the article and clause", () => {
    expect(motiveReference(findCatalogMotive("63j")!)).toBe("Art. 63, inc. j");
    expect(motiveReference(findCatalogMotive("14")!)).toBe("Art. 14");
    expect(motiveReference(findCatalogMotive("pedido-medico")!)).toBeNull();
  });
});

describe("motive search", () => {
  it("lists everything without a query", () => {
    expect(keys("  ")).toHaveLength(HR_CATALOG.length);
  });
  it("finds a motive by everyday words, without accents", () => {
    expect(keys("murió")).toEqual(["63j", "61"]);
    expect(keys("murio abuela")).toEqual(["63j"]);
    expect(keys("medico")[0]).toBe("pedido-medico");
  });
  it("puts matches in the name before matches in the keywords", () => {
    expect(keys("fallecimiento de familiar")[0]).toBe("63j");
    expect(keys("matrimonio").slice(0, 2)).toEqual(["52", "63b"]);
  });
  it.each(["63 j", "63j", "art. 63 inc. j", "artículo 63 inciso j"])("finds %s", (query) => {
    expect(keys(query)).toEqual(["63j"]);
  });
  it("matches article numbers exactly", () => {
    expect(keys("6")).toEqual([]);
    expect(keys("63").every((key) => key.startsWith("63"))).toBe(true);
  });
  it("returns nothing for unknown words", () => {
    expect(keys("zzz")).toEqual([]);
  });
});
