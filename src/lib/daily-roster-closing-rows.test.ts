import { expect, it } from "vitest";
import { closingConfirmation, closingRows, describeBlocker } from "./daily-roster-closing-rows";
import type { RosterClosingAgent, RosterClosingView } from "./daily-roster.server";

const agent = (staffId: string, period: RosterClosingAgent["period"] = null) => ({
  staffId,
  ledger: {
    guardMinutes: 9600,
    excessMinutes: 600,
    holidayMinutes: 0,
    tripMinutes: 0,
    eventMinutes: 0,
    generatedMinutes: 600,
  },
  compensatoryDates: [],
  period,
});
const period = { id: "p", staffId: "c", generatedMinutes: 600, externalTakenMinutes: 60 };
const view: RosterClosingView = {
  year: 2027,
  month: 2,
  blockers: [],
  agents: [
    agent("b"),
    agent("a"),
    agent("c", { ...period, origin: "daily_roster" }),
    agent("d", { ...period, origin: "manual" }),
  ],
  staff: ["a", "b", "c", "d"].map((id) => ({
    id,
    dni: id,
    name: `Agente ${id.toUpperCase()}`,
    isActive: true,
    balanceMinutes: 120,
  })),
};

it("computes the net and the resulting balance without cutting them to zero", () => {
  const rows = closingRows(view, { a: "24,5", b: "" });
  expect(
    rows.map(({ name, status, netMinutes, balanceMinutes }) => [
      name,
      status,
      netMinutes,
      balanceMinutes,
    ]),
  ).toEqual([
    ["Agente A", "open", -870, -750],
    ["Agente B", "open", 600, 720],
    ["Agente C", "closed", 540, 120],
    ["Agente D", "recorded_elsewhere", 540, 120],
  ]);
  const text = closingConfirmation(rows.slice(0, 2), "02/2027");
  expect(text).toContain("02/2027 de 2 agentes");
  expect(text).toContain("Quedan con saldo negativo: Agente A (−12 h 30 min).");
  expect(closingConfirmation(rows.slice(1, 2), "02/2027")).not.toContain("negativo");
});

it("rejects typed hours that are not a valid amount", () => {
  for (const text of ["-3", "doce", "99999"])
    expect(closingRows(view, { a: text })[0]).toMatchObject({
      externalTakenMinutes: null,
      netMinutes: null,
      balanceMinutes: null,
    });
});

it("explains every blocker", () => {
  const name = () => "Agente A";
  expect(describeBlocker({ kind: "before_start" }, name)).toContain("enero de 2027");
  expect(describeBlocker({ kind: "month_running" }, name)).toContain("no terminó");
  expect(describeBlocker({ kind: "unconfirmed", date: "2027-02-03" }, name)).toContain("03/02");
  expect(
    describeBlocker({ kind: "pending_activity", staffId: "a", date: "2027-02-03" }, name),
  ).toContain("Agente A");
});
