import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("daily roster migration", () => {
  const migration = readFileSync(
    new URL("../../drizzle/0038_daily_roster.sql", import.meta.url),
    "utf8",
  );

  it("only adds new tables and leaves the existing ones untouched", () => {
    const created = [...migration.matchAll(/CREATE TABLE "(\w+)"/g)].map((match) => match[1]);
    expect(created.sort()).toEqual([
      "calendar_holiday",
      "daily_roster",
      "daily_roster_audit",
      "daily_roster_entry",
      "staff_extra_activity",
      "trip_destination",
    ]);
    const altered = [...migration.matchAll(/ALTER TABLE "(\w+)"/g)].map((match) => match[1]);
    expect(altered.every((table) => created.includes(table))).toBe(true);
    expect(migration).not.toMatch(/\b(DROP|TRUNCATE|DELETE FROM|UPDATE "|INSERT INTO)/);
  });

  it("keeps the audit append-only", () => {
    expect(migration).toContain(
      'BEFORE UPDATE OR DELETE ON "daily_roster_audit" FOR EACH ROW EXECUTE FUNCTION "reject_compensatory_history_mutation"()',
    );
  });
});

describe("trip hours migrations", () => {
  const read = (name: string) =>
    readFileSync(new URL(`../../drizzle/${name}.sql`, import.meta.url), "utf8");
  const migration = read("0040_trip_typed_hours") + read("0041_drop_trip_destinations");

  it("only changes trips and removes the destination list", () => {
    const altered = [...migration.matchAll(/(?:ALTER TABLE|UPDATE) "(\w+)"/g)].map((m) => m[1]);
    expect(new Set(altered)).toEqual(new Set(["staff_extra_activity"]));
    const dropped = [...migration.matchAll(/DROP TABLE "(\w+)"/g)].map((match) => match[1]);
    expect(dropped).toEqual(["trip_destination"]);
    expect(migration).not.toMatch(/\b(TRUNCATE|DELETE FROM|INSERT INTO|CASCADE)\b/);
  });

  it("fills place and hours before the destination column is dropped", () => {
    expect(migration.indexOf('UPDATE "staff_extra_activity"')).toBeLessThan(
      migration.indexOf('DROP COLUMN "destination_id"'),
    );
  });
});
