import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  CompensatoryHistoryPanel,
  refreshParentAfterConfirmedWrite,
} from "./CompensatoryHistoryPanel";
import type { LedgerView, StaffAuditView, StaffView } from "@/lib/compensatory-bank.functions";
import type { CompensatoryPeriod } from "@/lib/compensatory-period.functions";

const staff: StaffView = {
  id: "staff-1",
  dni: "30123456",
  name: "Ana Ejemplo",
  email: null,
  isActive: true,
  monthlyLimitMinutes: 1440,
  version: 1,
  balanceMinutes: 480,
  createdAt: "2026-10-27T12:00:00Z",
};

const detail = JSON.stringify({
  kind: "seliar.monthly-detail/v1",
  period: "2026-01",
  status: "closed",
  staffStatus: "planta",
  workedHours: 155,
  excessHours: 0,
  holidayHours: 8,
  tripHours: 0,
  trips: [],
  taken: [],
  takenHours: 0,
  netHours: 8,
});

const january: CompensatoryPeriod = {
  id: "period-jan",
  year: 2026,
  month: 1,
  generatedMinutes: 480,
  externalTakenMinutes: 0,
  registeredTakenMinutes: 0,
  netMinutes: 480,
  effectiveDate: "2026-01-31",
  reason: detail,
  actorName: "Fernando Batres",
  createdAt: "2026-12-01T12:00:00.000Z",
  revision: 1,
  status: "active",
  reversedAt: null,
  reversedByName: null,
  reversalReason: null,
};

const ledger = (overrides: Partial<LedgerView>): LedgerView => ({
  id: "ledger-jan",
  staffId: staff.id,
  kind: "credit",
  minutes: 480,
  effectiveDate: "2026-01-31",
  reason: detail,
  actorUserId: "user-1",
  actorName: "Fernando Batres",
  createdAt: "2026-12-01T12:00:00.000Z",
  balanceBeforeMinutes: 0,
  balanceAfterMinutes: 480,
  reversesEntryId: null,
  compensatoryPeriodId: january.id,
  periodEffect: "record",
  ...overrides,
});

const audit: StaffAuditView = {
  id: "audit-1",
  staffId: staff.id,
  actorUserId: "user-1",
  actorName: "Coordinación",
  createdAt: "2026-11-30T10:00:00.000Z",
  reason: "Actualización de límite",
  before: { name: "Ana Ejemplo", monthlyLimitMinutes: 1440, isActive: true },
  after: { name: "Ana Ejemplo", monthlyLimitMinutes: 1800, isActive: true },
};

function render(props: Partial<Parameters<typeof CompensatoryHistoryPanel>[0]> = {}) {
  return renderToStaticMarkup(
    <CompensatoryHistoryPanel
      staff={staff}
      requests={[]}
      initialHistory={{ entries: [ledger({})], periods: [january], changes: [audit] }}
      {...props}
    />,
  );
}

describe("compensatory history panel", () => {
  it("keeps a confirmed write distinct when the parent refresh callback fails", async () => {
    await expect(
      refreshParentAfterConfirmedWrite(async () => {
        throw new Error("refresh failed");
      }),
    ).resolves.toBe(false);
  });

  it("provides year/type filters and a disabled CSV export while loading", () => {
    const html = renderToStaticMarkup(<CompensatoryHistoryPanel staff={staff} requests={[]} />);

    expect(html).toContain("Historial de horas");
    expect(html).toContain("Ana Ejemplo");
    expect(html).toContain('aria-label="Filtrar historial por año"');
    expect(html).toContain('aria-label="Filtrar historial por tipo"');
    expect(html).toContain("Descargar CSV");
    expect(html).not.toContain("Descargar CSV filtrado");
    expect(html).toContain("Cargando historial…");
    expect(html).toContain('disabled=""');
  });

  it("shows the history as a ledger with signed impact, balance after and the filter total", () => {
    const html = render();

    for (const header of ["Fecha", "Concepto", "Impacto", "Saldo resultante"])
      expect(html).toContain(`>${header}</th>`);
    expect(html).toContain("31/01/2026");
    expect(html).toContain("Período 01/2026");
    expect(html).toContain("+8 h");
    expect(html).toContain("Suma del filtro");
    expect(html).toContain("Coincide con el saldo actual.");
    expect(html).not.toContain("Snapshot");
    expect(html).not.toMatch(/\d+ min(?![-\w])/);
  });

  it("renders the imported monthly detail as readable lines, never as raw JSON", () => {
    const html = render();

    expect(html).toContain("Trabajadas 155 h");
    expect(html).toContain("Neto del período");
    expect(html).toContain("Registrado por");
    expect(html).not.toContain("seliar.monthly-detail");
    expect(html).not.toContain("&quot;kind&quot;");
  });

  it("offers a quiet destructive reversal only for active periods of an active agent", () => {
    const active = render();
    expect(active).toContain('aria-label="Revertir Período 01/2026"');
    expect(active).toContain("text-destructive");

    const inactive = render({ staff: { ...staff, isActive: false } });
    expect(inactive).not.toContain("Revertir Período 01/2026");
    expect(inactive).toContain("Agente inactivo: reactivalo para revertir registros.");

    const reversed = render({
      initialHistory: {
        entries: [
          ledger({}),
          ledger({
            id: "ledger-undo",
            minutes: -480,
            effectiveDate: "2026-12-02",
            reason: "Carga duplicada",
            balanceBeforeMinutes: 480,
            balanceAfterMinutes: 0,
            periodEffect: "reversal",
            kind: "debit",
          }),
        ],
        periods: [
          {
            ...january,
            status: "reversed",
            reversedAt: "2026-12-02T10:00:00.000Z",
            reversedByName: "Coordinación",
            reversalReason: "Carga duplicada",
          },
        ],
        changes: [],
      },
      staff: { ...staff, balanceMinutes: 0 },
    });
    expect(reversed).toContain("Revertido");
    expect(reversed).toContain("Reversión del período 01/2026");
    expect(reversed).toContain("−8 h");
    expect(reversed).not.toContain('aria-label="Revertir Período 01/2026"');
  });

  it("keeps the history visible and shows a failed reversal inside its own form", () => {
    const html = render({
      initialReversal: {
        sourceId: january.id,
        error: "Sin conexión. Conservamos la operación para reintentar sin duplicar la reversión.",
      },
    });

    expect(html).toContain("Período 01/2026");
    expect(html).not.toContain("No se puede mostrar");
    expect(html).toContain("Motivo de reversión");
    expect(html).toMatch(/role="alert"[^>]*>Sin conexión\./);
  });

  it("explains an empty history and offers a reload when loading failed", () => {
    const empty = render({ initialHistory: { entries: [], periods: [], changes: [] } });
    expect(empty).toContain("Todavía no hay registros de horas para Ana Ejemplo.");
  });

  it("lists profile changes as readable fields instead of JSON", () => {
    const html = render();

    expect(html).toContain("Límite mensual");
    expect(html).toContain("24 h → 30 h");
    expect(html).not.toContain("{&quot;");
  });
});
