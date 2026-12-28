import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PendingRequestsByMonth } from "./PendingRequestsByMonth";

const request = (
  id: string,
  name: string,
  requestedDate: string | null,
  compensatoryDate = "",
) => ({
  id,
  name,
  requestedDate,
  compensatoryDate: requestedDate ?? compensatoryDate,
  hoursLabel: "24 h",
});

const render = (
  requests: ReturnType<typeof request>[],
  serviceDay: string | undefined = "2026-12-28",
) =>
  renderToStaticMarkup(
    <PendingRequestsByMonth requests={requests} serviceDay={serviceDay} onOpen={() => {}} />,
  );

describe("PendingRequestsByMonth", () => {
  it("splits the queue into the current month and the following ones, in date order", () => {
    const html = render([
      request("c", "Agent February", "2027-02-09"),
      request("b", "Agent Late January", "2027-01-17"),
      request("a", "Agent Early January", "2027-01-10"),
    ]);

    const order = [
      "Diciembre 2026",
      "mes vigente",
      "Sin pedidos pendientes este mes.",
      "Enero 2027",
      "2 pedidos",
      "Agent Early January",
      "Agent Late January",
      "Febrero 2027",
      "1 pedido",
      "Agent February",
    ].map((text) => html.indexOf(text));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("colors the current month differently from the following months", () => {
    const html = render([
      request("a", "Agent Now", "2026-12-30"),
      request("b", "Agent Later", "2027-01-10"),
    ]);
    const rows = html.split("<article").slice(1);

    expect(rows[0]).toContain("border-l-warning bg-warning-soft");
    expect(rows[1]).toContain("border-l-primary bg-card");
    expect(html).not.toContain("Sin pedidos pendientes este mes.");
  });

  it("shows a large short date and hours, and no status or email", () => {
    const html = render([request("a", "Agent One", "2027-01-10")]);

    expect(html).toContain('<time dateTime="2027-01-10">dom 10 ene</time>');
    expect(html).toMatch(/<p class="[^"]*text-lg[^"]*"><time/);
    expect(html).toMatch(/<p class="[^"]*text-lg[^"]*">24 h<\/p>/);
    expect(html).not.toContain("Pendiente de decisión");
    expect(html).not.toContain("Fecha solicitada");
    expect(html).not.toContain("@");
  });

  it("falls back to the original date when a request has no requested date", () => {
    const html = render([request("a", "Agent One", null, "2027-02-13")]);

    expect(html).toContain("Febrero 2027");
    expect(html).toContain("sáb 13 feb");
  });

  it("does not invent a current month while the service day is unknown", () => {
    const html = renderToStaticMarkup(
      <PendingRequestsByMonth
        requests={[request("a", "Agent One", "2027-01-10")]}
        onOpen={() => {}}
      />,
    );

    expect(html).toContain("Enero 2027");
    expect(html).not.toContain("mes vigente");
  });
});
