import { expect, it } from "vitest";
import { isReferencedRowError } from "./referenced-row-error";

it("recognizes a record in use, wrapped or not, on every PostgreSQL version", () => {
  const driver = (code: string) => Object.assign(new Error("violates"), { code });
  expect(isReferencedRowError(driver("23503"))).toBe(true);
  expect(isReferencedRowError(new Error("Failed query", { cause: driver("23001") }))).toBe(true);
  expect(isReferencedRowError(new Error("Failed query", { cause: driver("40001") }))).toBe(false);
  expect(isReferencedRowError(null)).toBe(false);
});
