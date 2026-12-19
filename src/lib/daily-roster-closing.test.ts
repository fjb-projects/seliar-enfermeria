import { expect, it } from "vitest";
import { describePeriodDetail, parsePeriodDetail } from "./compensatory-period-import";
import { buildClosingReason } from "./daily-roster-closing";

const input = (count: number) => ({
  year: 2027,
  month: 2,
  ledger: {
    staffId: "a",
    guardMinutes: 9600,
    excessMinutes: 0,
    holidayMinutes: 90,
    tripMinutes: 360 * count,
    eventMinutes: 720,
    generatedMinutes: 810 + 360 * count,
    credited: [
      { activityId: "event", minutes: 720 },
      ...Array.from({ length: count }, () => ({ activityId: "trip", minutes: 360 })),
    ],
    pending: [],
  },
  externalTakenMinutes: 0,
  activities: [
    { id: "event", date: "2027-02-03", destinationId: null, description: "Evento deportivo" },
    { id: "trip", date: "2027-02-10", destinationId: "d", description: null },
  ] as never,
  destinations: [{ id: "d", name: "Destino" }] as never,
});

it("stores a breakdown that the history can read, with trips and events", () => {
  const lines = describePeriodDetail(parsePeriodDetail(buildClosingReason(input(1)))!);
  expect(lines.join("\n")).toContain("Eventos 12 h");
  expect(lines.join("\n")).toContain("Viajes y eventos: 03/02 Evento deportivo");
});

it("keeps the totals within the limit when the list does not fit", () => {
  const reason = buildClosingReason(input(60));
  expect(reason.length).toBeLessThanOrEqual(1000);
  const detail = parsePeriodDetail(reason)!;
  expect(detail).toMatchObject({ tripHours: 360, trips: [] });
  expect(describePeriodDetail(detail).join("\n")).toContain("ver el detalle en el parte diario");
});

it("shows a negative net with its sign, also under one hour", () => {
  const reason = buildClosingReason({ ...input(0), externalTakenMinutes: 840 });
  expect(describePeriodDetail(parsePeriodDetail(reason)!).join("\n")).toContain("Neto −0 h 30 min");
});
