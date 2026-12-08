import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../drizzle/0036_staff_account_link.sql", import.meta.url),
  "utf8",
);

describe("staff account link migration", () => {
  it("only adds one-to-one link tables", () => {
    expect(migration).toContain('"staff_id" uuid PRIMARY KEY NOT NULL');
    expect(migration).toContain('UNIQUE("user_id")');
    expect(migration).not.toMatch(/DROP |TRUNCATE|DELETE FROM|UPDATE "/i);
    expect(migration).not.toMatch(/ALTER TABLE "(?!staff_account_link)/);
  });
  it("refuses to delete a linked agent instead of unlinking it silently", () => {
    expect(migration).toMatch(
      /REFERENCES "public"\."compensatory_staff"\("id"\) ON DELETE restrict/,
    );
  });
});
