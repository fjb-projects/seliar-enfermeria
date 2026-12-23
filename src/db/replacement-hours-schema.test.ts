import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("adds only the replacement hours table", () => {
  const migration = readFileSync(
    new URL("../../drizzle/0043_replacement_hours.sql", import.meta.url),
    "utf8",
  );
  const tables = [...migration.matchAll(/(?:CREATE|ALTER) TABLE "(\w+)"/g)].map((m) => m[1]);
  expect(new Set(tables)).toEqual(new Set(["replacement_hours_entry"]));
  expect(migration).not.toMatch(/\b(DROP|TRUNCATE|DELETE FROM|UPDATE "|INSERT INTO)/);
});
