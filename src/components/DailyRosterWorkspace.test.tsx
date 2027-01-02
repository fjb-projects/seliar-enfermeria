import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/daily-roster.functions", () => ({
  addCalendarHoliday: vi.fn(),
  closeRosterAgentMonth: vi.fn(),
  confirmRosterDay: vi.fn(),
  getRosterClosing: vi.fn(),
  getRosterDay: vi.fn(),
  getRosterMonth: vi.fn(),
  removeCalendarHoliday: vi.fn(),
  saveRosterActivity: vi.fn(),
  saveRosterPlan: vi.fn(),
  voidRosterActivity: vi.fn(),
}));
vi.mock("@/lib/compensatory-period.functions", () => ({ reverseCompensatoryPeriod: vi.fn() }));

import { ClosingTable } from "./DailyRosterClosing";
import { DailyRosterMonth } from "./DailyRosterMonth";
import { DailyRosterWorkspace } from "./DailyRosterWorkspace";
import { closingRows } from "@/lib/daily-roster-closing-rows";
import type {
  RosterClosingView,
  RosterDayView,
  RosterEntry,
  RosterMonthView,
} from "@/lib/daily-roster.server";

const ledger = {
  staffId: "a",
  guardMinutes: 10_080,
  excessMinutes: 480,
  holidayMinutes: 480,
  tripMinutes: 0,
  eventMinutes: 0,
  generatedMinutes: 960,
  credited: [],
  pending: [],
};
const month: RosterMonthView = {
  year: 2027,
  month: 3,
  today: "2027-03-03",
  days: [
    { date: "2027-03-01", status: "confirmed" },
    { date: "2027-03-02", status: "planned" },
  ],
  agents: [{ staffId: "a", confirmed: ledger, projected: { ...ledger, generatedMinutes: 2400 } }],
  notices: [{ kind: "unconfirmed", date: "2027-03-02" }],
  holidays: [],
  tripPlaces: [],
  units: ["Móvil 2", "Móvil 15"],
  staff: [
    { id: "a", dni: "11111111", name: "Agente A", isActive: true, balanceMinutes: 0 },
    { id: "b", dni: "22222222", name: "Agente B", isActive: true, balanceMinutes: 0 },
  ],
};
const entry: RosterEntry = {
  staffId: "a",
  kind: "guard",
  unit: "M3",
  startMinute: 420,
  endMinute: 1860,
  note: null,
};
const roster = (status: "planned" | "confirmed") =>
  ({ planned: [entry], worked: [{ ...entry, staffId: "b" }], status, version: 1 }) as never;
const day = (overrides: Partial<RosterDayView> = {}): RosterDayView => ({
  date: "2027-03-02",
  roster: null,
  activities: [],
  approvedCompensatories: [],
  ...overrides,
});
const render = (initialDay: RosterDayView) =>
  renderToStaticMarkup(<DailyRosterWorkspace initialMonth={month} initialDay={initialDay} />);

const argentina = (time: string) => new Date(`${time}:00-03:00`);

describe("daily roster page", () => {
  // The guard of the fixtures, on 02/03, ends on 03/03 at 07:00.
  beforeAll(() => void vi.useFakeTimers({ toFake: ["Date"] }));
  beforeEach(() => void vi.setSystemTime(argentina("2027-03-03T12:00")));
  afterAll(() => void vi.useRealTimers());

  const blockedConfirm = /<button[^>]*disabled=""[^>]*>Confirmar lo trabajado<\/button>/;

  it("keeps a past plan as a plan while its last guard is running", () => {
    vi.setSystemTime(argentina("2027-03-03T06:59"));
    const html = render(day({ roster: roster("planned") }));
    expect(html).toContain("Planificación del 02/03");
    expect(html).toContain("Se confirma cuando termine la última guardia.");
    expect(html).toContain("Se habilita el 03/03 a las 07:00");
    expect(html).toMatch(blockedConfirm);
    expect(html).not.toContain("Confirmar parte");
  });

  it("enables the confirmation once the last guard ends", () => {
    vi.setSystemTime(argentina("2027-03-03T07:00"));
    const html = render(day({ roster: roster("planned") }));
    expect(html).toContain("Confirmar parte");
    expect(html).not.toContain("Se habilita el");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Confirmar parte/);
  });

  it("says from when today's plan can be confirmed", () => {
    const html = render(day({ date: "2027-03-03", roster: roster("planned") }));
    expect(html).toContain("Se habilita el 04/03 a las 07:00");
    expect(html).toMatch(blockedConfirm);
  });

  it("enables a day with only absences when the day is over", () => {
    const planned = [{ ...entry, kind: "leave", unit: null, startMinute: null, endMinute: null }];
    const html = render(
      day({
        date: "2027-03-03",
        roster: { planned, worked: [], status: "planned", version: 1 } as never,
      }),
    );
    expect(html).toContain("Se habilita el 04/03 a las 00:00");
  });

  it("offers the previous cycle for a day without a plan and links the pending days", () => {
    const html = render(day({ date: "2027-03-05" }));
    expect(html).toContain("Copiar del 01/03");
    expect(html).toContain("Sin planificación cargada.");
    expect(html).toContain("Abrir el 02/03");
    expect(html).toContain("Confirmar el 02/03");
  });

  it("offers loading the day from a photo of the roster next to the copy", () => {
    const html = render(day({ date: "2027-03-05" }));
    expect(html).toMatch(/Copiar del 01\/03<\/button><button[^>]*>.*Cargar desde imagen<\/button>/);
  });

  it("asks to confirm a past plan and warns about an approved compensatory", () => {
    const html = render(
      day({
        roster: roster("planned"),
        approvedCompensatories: [{ staffId: "a", date: "2027-03-02" }] as never,
      }),
    );
    expect(html).toContain("Confirmar parte");
    expect(html).toContain("24 h, de 07:00 a 07:00 del día siguiente.");
    expect(html).toContain("Tiene un compensatorio aprobado para esta fecha.");
    expect(html).not.toContain("Motivo de la corrección");
  });

  it("shows what was worked apart from the plan once the day is confirmed", () => {
    const html = render(day({ roster: roster("confirmed") }));
    expect(html).toContain("Confirmado. Suma al acumulado.");
    expect(html.indexOf("Agente B")).toBeLessThan(html.indexOf("Ver lo previsto"));
    expect(html.indexOf("Agente A")).toBeGreaterThan(html.indexOf("Ver lo previsto"));
    expect(html).not.toContain("Confirmar parte");
  });

  it("offers a trip from each worked row and keeps the trips next to the roster", () => {
    const html = render(day({ roster: roster("confirmed") }));
    expect(html).toContain('aria-label="Cargar viaje o evento de Agente B"');
    expect(html).toContain("1 agente · 24 h");
    expect(html).toContain('aria-label="Agregar viaje o evento"');
    expect(html).toContain("Ninguno cargado.");
    expect(html).not.toContain(">Nota<");
    expect(html).toContain("data-hide-calm-backdrop");
    // The notices fold into one line until opened.
    expect(html).toMatch(/<details class="relative[^"]*">/);
    expect(html).toMatch(/1 para revisar<span[^>]*> en 03\/2027<\/span>/);
  });

  it("lists the plan by unit with the hours in a column and the note folded", () => {
    const planned = [
      { ...entry, unit: "M15", note: null },
      { ...entry, staffId: "b", unit: "M2", note: "Entra más tarde" },
    ];
    const html = render(
      day({ roster: { planned, worked: [], status: "planned", version: 1 } as never }),
    );
    expect(html.indexOf("Agente B")).toBeLessThan(html.indexOf("Agente A"));
    expect(html).toContain('aria-label="Nota de la fila 1" aria-expanded="true"');
    expect(html).toContain('aria-label="Nota de la fila 2" aria-expanded="false"');
    expect(html).toContain("2 agentes · 48 h");
    expect(html.indexOf("Agregar agente")).toBeLessThan(html.indexOf("Confirmar parte"));
  });

  it("folds each complete row into a summary that opens it", () => {
    const planned = [
      { ...entry, unit: "M2" },
      { ...entry, staffId: "b", unit: "M15", startMinute: null, endMinute: null },
    ];
    const html = render(
      day({ roster: { planned, worked: [], status: "planned", version: 1 } as never }),
    );
    const summaries = [
      ...html.matchAll(/<button[^>]*aria-controls="[^"]*-fields"[^>]*>(.*?)<\/button>/g),
    ];
    const text = (match: RegExpMatchArray) => match[1]!.replace(/<[^>]+>/g, " ");
    expect(summaries).toHaveLength(2);
    expect(summaries[0]![0]).toContain('aria-expanded="false"');
    expect(text(summaries[0]!)).toMatch(/Agente A.*M2 · 07:00–07:00 · 24 h/);
    // A row still missing something is left open, with nothing to fold.
    expect(summaries[1]![0]).toContain('aria-expanded="true"');
    expect(summaries[1]![0]).toContain('disabled=""');
  });

  it("offers the usual times in a list, keeps an unusual one and lets it be typed", () => {
    const planned = [{ ...entry, startMinute: 19 * 60 + 30, endMinute: 22 * 60 }];
    const html = render(
      day({ roster: { planned, worked: [], status: "planned", version: 1 } as never }),
    );
    const select = (field: string) =>
      html.match(new RegExp(`<select[^>]*id="[^"]*-${field}"[^>]*>(.*?)</select>`))?.[1] ?? "";
    const options = (field: string) =>
      [...select(field).matchAll(/>([^<]+)<\/option>/g)].map((m) => m[1]);
    expect(options("start")).toEqual([
      "—",
      "06:00",
      "07:00",
      "08:00",
      "14:00",
      "19:30",
      "Otro horario…",
    ]);
    expect(options("end")).toEqual([
      "—",
      "06:00",
      "07:00",
      "08:00",
      "14:00",
      "22:00",
      "Otro horario…",
    ]);
    expect(select("start")).toMatch(/<option value="19:30" selected="">/);
    expect(select("end")).toMatch(/<option value="22:00" selected="">/);
  });

  it("offers the units of the catalog and keeps a unit typed before", () => {
    const html = render(day({ roster: roster("planned") }));
    const select = html.match(/<select[^>]*id="[^"]*-unit"[^>]*>(.*?)<\/select>/)?.[1] ?? "";
    expect([...select.matchAll(/>([^<]+)<\/option>/g)].map((m) => m[1])).toEqual([
      "—",
      "Móvil 2",
      "Móvil 15",
      "Flotantes",
      "M3",
    ]);
    expect(select).toMatch(/<option value="M3" selected="">/);
  });

  it("keeps the confirmed total apart from the projected one", () => {
    const html = renderToStaticMarkup(
      <DailyRosterMonth view={month} name={() => "Agente A"} busy={false} onOpenMonth={() => {}} />,
    );
    expect(html).toContain("Cuenta 1 día confirmado de 2 cargados.");
    expect(html).toContain("16 h");
    expect(html).toContain("40 h");
  });

  it("offers registering only the open agents, and only when nothing blocks the month", () => {
    const agent = { compensatoryDates: ["2027-02-03"], ledger, period: null };
    const period = { id: "p", staffId: "b", generatedMinutes: 960, externalTakenMinutes: 0 };
    const closing = {
      year: 2027,
      month: 2,
      blockers: [],
      agents: [
        { ...agent, staffId: "a" },
        { ...agent, staffId: "b", period: { ...period, origin: "daily_roster" as const } },
      ],
      staff: month.staff,
    };
    const render = (view: RosterClosingView, taken: Record<string, string> = {}) =>
      renderToStaticMarkup(
        <ClosingTable
          view={view}
          rows={closingRows(view, taken)}
          taken={taken}
          failures={{}}
          busy={false}
          onTaken={() => {}}
          onOpenDate={() => {}}
          onRegister={() => {}}
          onRevert={() => {}}
        />,
      );
    const html = render(closing, { a: "20" });
    expect(html).toContain("Registrar 1 agente");
    expect(html).toContain("−4 h");
    expect(html).toContain("sin solicitud en la app: 03/02");
    expect(html).toContain("Revertir el cierre de Agente B");
    expect(html).not.toContain("Revertir el cierre de Agente A");

    const blocked = render({ ...closing, blockers: [{ kind: "unconfirmed", date: "2027-02-09" }] });
    expect(blocked).toContain("Abrir el 09/02");
    expect(blocked).not.toContain("Horas tomadas fuera de la app por");
    expect(blocked).toMatch(/<button[^>]*disabled=""[^>]*>Registrar 1 agente/);
  });
});
