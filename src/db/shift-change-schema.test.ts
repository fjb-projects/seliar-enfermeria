import { readFileSync } from "node:fs";
import { getTableColumns } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import {
  compensatoryDecisionNotification,
  compensatoryDecisionNotificationAttempt,
  shiftChangeNotification,
  shiftChangeNotificationAttempt,
  shiftChangeRequest,
} from "./schema";

const migration = readFileSync(
  new URL("../../drizzle/0042_shift_change_requests.sql", import.meta.url),
  "utf8",
);
const shape = (table: PgTable) =>
  Object.entries(getTableColumns(table)).map(([key, column]) => [
    key,
    column.name,
    column.columnType,
    column.notNull,
  ]);

describe("shift change schema", () => {
  it("keeps the notification tables interchangeable with the compensatory ones", () => {
    expect(shape(shiftChangeNotification)).toEqual(shape(compensatoryDecisionNotification));
    expect(shape(shiftChangeNotificationAttempt)).toEqual(
      shape(compensatoryDecisionNotificationAttempt),
    );
  });
  it("links both agents and does not store a counterpart email", () => {
    expect(Object.keys(getTableColumns(shiftChangeRequest))).not.toContain("counterpartEmail");
    expect(getTableConfig(shiftChangeRequest).checks.map((item) => item.name)).toEqual(
      expect.arrayContaining([
        "shift_change_request_agents_differ",
        "shift_change_request_coverage_shape",
      ]),
    );
  });
  it("only adds objects and makes the audit append-only", () => {
    expect(migration).not.toMatch(/\bDROP\b|\bTRUNCATE\b|DELETE FROM|UPDATE "/i);
    expect(migration).not.toMatch(/ALTER TABLE "(?!shift_change_)/);
    expect(migration).toContain('CREATE TRIGGER "shift_change_request_audit_append_only"');
  });
});
