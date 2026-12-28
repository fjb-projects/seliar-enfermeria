import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("adds only the news tables and their first categories", () => {
  const migration = readFileSync(new URL("../../drizzle/0044_news.sql", import.meta.url), "utf8");
  const tables = [...migration.matchAll(/(?:CREATE TABLE|ALTER TABLE|INSERT INTO) "(\w+)"/g)].map(
    (m) => m[1],
  );
  expect(new Set(tables)).toEqual(new Set(["news_category", "news_post"]));
  expect(migration).not.toMatch(/\b(DROP|TRUNCATE|DELETE FROM|UPDATE ")/);
});

it("adds the photo as one optional column", () => {
  const migration = readFileSync(
    new URL("../../drizzle/0045_news_photo.sql", import.meta.url),
    "utf8",
  );
  expect(migration.trim()).toBe('ALTER TABLE "news_post" ADD COLUMN "photo_id" uuid;');
});
