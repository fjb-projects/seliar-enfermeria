import { describe, expect, it } from "vitest";
import { hasNursingDegree } from "./agent-registration";

describe("hasNursingDegree", () => {
  it.each(["1234 L", "1234L", "1234 l", "1234 L. "])("recognizes %j", (value) => {
    expect(hasNursingDegree(value)).toBe(true);
  });
  it.each(["1234", "VER", "RN", "L", "", null, undefined])("ignores %j", (value) => {
    expect(hasNursingDegree(value)).toBe(false);
  });
});
