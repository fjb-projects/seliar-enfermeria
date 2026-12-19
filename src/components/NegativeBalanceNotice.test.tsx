import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { NegativeBalanceNotice } from "./NegativeBalanceNotice";

const render = (balances: number[]) =>
  renderToStaticMarkup(
    <NegativeBalanceNotice
      staff={balances.map((balanceMinutes, index) => ({
        id: String(index),
        name: `Agente ${index}`,
        balanceMinutes,
      }))}
      disabled={false}
      onSelect={() => {}}
    />,
  );

it("lists only the agents below zero with their real balance", () => {
  const html = render([600, -90, 0]);
  expect(html).toContain("Agentes con saldo negativo: 1");
  expect(html).toContain("Agente 1");
  expect(html).toContain("−1 h 30 min");
  expect(html).not.toContain("Agente 0");
  expect(html).not.toContain("Agente 2");
  expect(render([600, 0])).toBe("");
});
