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

it("adds the story link as one optional, unique column and fills the published ones", () => {
  const migration = readFileSync(
    new URL("../../drizzle/0047_news_slug.sql", import.meta.url),
    "utf8",
  );
  expect(migration).toContain('ALTER TABLE "news_post" ADD COLUMN "slug" text;');
  expect(migration).toContain('CREATE UNIQUE INDEX "news_post_slug_unique"');
  expect(migration).toContain("published_at IS NOT NULL");
  expect(migration).not.toMatch(/\b(DROP|TRUNCATE|DELETE FROM)\b/);
});
