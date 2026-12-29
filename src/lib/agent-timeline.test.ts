import { describe, expect, it } from "vitest";
import { timelinePage, type TimelineRow } from "./agent-timeline";

const shift = {
  requester: "Prueba, Ana",
  counterpart: "Ficticio, Luis",
  asked: true,
  guardDate: "2026-12-13",
};
const request = {
  hours: "24 horas",
  minutes: 1440,
  typedDate: "26/12",
  requestedDate: "2026-12-26",
};
const texts = (...rows: unknown[]) =>
  timelinePage(
    rows.map((row, index) => ({
      id: String(index),
      date: "2026-12-01",
      ...(row as object),
    })) as TimelineRow[],
    20,
  ).events.map(({ title, detail }) => `${title} | ${detail}`);

describe("agent timeline", () => {
  it("describes every kind of event in plain words", () => {
    expect(
      texts(
        {
          kind: "novelty",
          data: {
            name: "Mudanza",
            article: "63",
            clause: "g",
            startDate: "2026-12-01",
            endDate: "2026-12-02",
          },
        },
        { kind: "request", data: request },
        { kind: "request_approved", data: { ...request, minutes: null, requestedDate: null } },
        { kind: "period", data: { year: 2026, month: 11, minutes: 720 } },
        { kind: "period", data: { year: 2024, month: null, minutes: -60 } },
        { kind: "debit", data: { minutes: -90, reason: "Ajuste" } },
        { kind: "shift", data: shift },
        { kind: "shift", data: { ...shift, asked: false } },
        { kind: "trip", data: { description: "Rosario", minutes: 360 } },
        { kind: "event", data: { description: null, minutes: null } },
        { kind: "replacement", data: { minutes: 600, detail: "Licencia" } },
      ),
    ).toEqual([
      "Mudanza | Novedad · Art. 63, inc. g · Del 01/12 al 02/12",
      "Pidió un compensatorio | 24 h · para el 26/12",
      "Compensatorio aprobado | 24 horas · para el 26/12",
      "Horas de noviembre de 2026 cargadas | +12 h en el banco",
      "Horas de 2024 cargadas | −1 h en el banco",
      "Horas restadas del banco | −1 h 30 min · Ajuste",
      "Pidió un cambio de guardia | Con Ficticio, Luis · guardia del 13/12",
      "Le pidieron un cambio de guardia | Con Prueba, Ana · guardia del 13/12",
      "Viaje registrado | Rosario · 6 h",
      "Evento registrado | ",
      "Horas de reemplazo cargadas | +10 h · Licencia",
    ]);
  });
  it("cuts the page and says whether there is more", () => {
    const rows = Array.from({ length: 11 }, (_, index) => ({
      id: String(index),
      date: "2026-12-01",
      kind: "event",
      data: { description: null, minutes: null },
    })) as TimelineRow[];
    expect(timelinePage(rows, 10)).toMatchObject({ hasMore: true });
    expect(timelinePage(rows, 10).events).toHaveLength(10);
    expect(timelinePage(rows, 11).hasMore).toBe(false);
  });
});
