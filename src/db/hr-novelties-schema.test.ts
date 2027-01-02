import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("adds only the HR novelty tables", () => {
  const migration = readFileSync(
    new URL("../../drizzle/0046_hr_novelties.sql", import.meta.url),
    "utf8",
  );
  const tables = [...migration.matchAll(/(?:CREATE|ALTER) TABLE "(\w+)"/g)].map((m) => m[1]);
  expect(new Set(tables)).toEqual(
    new Set(["hr_motive", "hr_novelty", "hr_novelty_audit", "hr_report", "hr_report_event"]),
  );
  expect(migration).not.toMatch(/\b(DROP|TRUNCATE|DELETE FROM|UPDATE "|INSERT INTO)/);
});
it("only adds the presentation columns", () => {
  const migration = readFileSync(
    new URL("../../drizzle/0048_hr_novelty_presentation.sql", import.meta.url),
    "utf8",
  );
  expect(migration).toContain('ADD COLUMN "present_from" text');
  expect(migration).toContain('ADD COLUMN "in_report" boolean DEFAULT true NOT NULL');
  expect(migration).not.toMatch(/\b(DROP|TRUNCATE|DELETE FROM|UPDATE "|INSERT INTO)/);
});
