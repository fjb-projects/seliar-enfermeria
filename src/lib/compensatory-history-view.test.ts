import { describe, expect, it } from "vitest";
import {
  buildCompensatoryHistoryRows,
  buildCompensatoryHistoryCsv,
  canReverseCompensatoryHistoryMovement,
  compensatoryRequestActionLabel,
  compensatoryRequestPhaseLabel,
  formatHistoryDate,
  formatHistoryHours,
  historyImpactTotal,
  isExpiredPendingRequest,
  type CompensatoryHistoryPeriod,
} from "./compensatory-history-view";

const period: CompensatoryHistoryPeriod = {
  id: "period-1",
  year: 2026,
  month: 4,
  generatedMinutes: 600,
  externalTakenMinutes: 120,
  registeredTakenMinutes: 0,
  netMinutes: 480,
  effectiveDate: "2026-04-30",
  reason: "Abril",
  actorName: "Coordinación",
  createdAt: "2026-05-01T12:00:00.000Z",
  revision: 2,
  status: "reversed",
  reversedAt: "2026-05-02T12:00:00.000Z",
  reversedByName: "Administración",
  reversalReason: "Corrección autorizada",
};

describe("compensatory history view model", () => {
  const record = {
    id: "ledger-record",
    compensatoryPeriodId: period.id,
    periodEffect: "record" as const,
    minutes: 480,
    effectiveDate: "2026-04-30",
    balanceBeforeMinutes: 0,
    balanceAfterMinutes: 480,
  };
  const reversal = {
    id: "ledger-reversal",
    compensatoryPeriodId: period.id,
    periodEffect: "reversal" as const,
    minutes: -480,
    effectiveDate: "2026-05-02",
    reason: "Corrección autorizada",
    balanceBeforeMinutes: 480,
    balanceAfterMinutes: 0,
  };

  it("lists a period and its reversal as separate ledger rows with the balance after each", () => {
    const rows = buildCompensatoryHistoryRows({
      periods: [period],
      entries: [record, reversal],
      requests: [],
    });

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      kind: "movement",
      label: "Reversión del período 04/2026",
      date: "2026-05-02",
      balanceImpactMinutes: -480,
      balanceAfterMinutes: 0,
      reason: "Corrección autorizada",
    });
    expect(rows[1]).toMatchObject({
      kind: "period",
      label: "Período 04/2026",
      periodNetMinutes: 480,
      balanceImpactMinutes: 480,
      balanceAfterMinutes: 480,
      reversed: true,
      reason: "Abril",
    });
    expect(rows[1]?.summary).toContain("Revertido el 02/05/2026 por Administración");
    expect(rows[1]?.summary).toContain("Corrección autorizada");
    expect(rows.map((row) => row.summary).join(" ")).not.toMatch(/\bmin\b/);
    expect(historyImpactTotal(rows)).toBe(0);
  });

  it("keeps the period reason apart so it is never mixed into the summary", () => {
    const detail = JSON.stringify({ kind: "seliar.monthly-detail/v1", netHours: 8 });
    const [row] = buildCompensatoryHistoryRows({
      periods: [{ ...period, status: "active", reason: detail }],
      entries: [record],
      requests: [],
    });
    expect(row).toMatchObject({ reason: detail, reversed: false, summary: "" });
  });

  it("marks a reversed manual movement and keeps its balance after", () => {
    const manual = {
      id: "manual-1",
      kind: "debit",
      minutes: -90,
      effectiveDate: "2026-03-10",
      reason: "Ajuste",
      balanceAfterMinutes: 30,
    };
    const undo = {
      id: "undo-1",
      kind: "reversal",
      minutes: 90,
      effectiveDate: "2026-03-11",
      reversesEntryId: "manual-1",
      balanceAfterMinutes: 120,
    };
    const rows = buildCompensatoryHistoryRows({
      periods: [],
      entries: [manual, undo],
      requests: [],
    });
    expect(rows.find((row) => row.sourceId === "manual-1")).toMatchObject({
      reversed: true,
      balanceAfterMinutes: 30,
      label: "Ajuste de saldo",
    });
    expect(rows.find((row) => row.sourceId === "undo-1")).toMatchObject({
      reversed: false,
      label: "Reversión de movimiento",
    });
  });

  it("formats dates as day/month/year and hours with sign", () => {
    expect(formatHistoryDate("2026-01-31")).toBe("31/01/2026");
    expect(formatHistoryDate("2026-05-02T12:00:00.000Z")).toBe("02/05/2026");
    expect(formatHistoryDate("")).toBe("Sin fecha");
    expect(formatHistoryHours(480, { signed: true })).toBe("+8 h");
    expect(formatHistoryHours(-90, { signed: true })).toBe("−1 h 30 min");
    expect(formatHistoryHours(0, { signed: true })).toBe("0 h");
    expect(formatHistoryHours(45)).toBe("45 min");
  });

  it("keeps request rows without balance effect and exports a readable, safe CSV", () => {
    const rows = buildCompensatoryHistoryRows({
      periods: [
        {
          ...period,
          status: "active",
          reason: JSON.stringify({
            kind: "seliar.monthly-detail/v1",
            period: "2026-04",
            status: "closed",
            workedHours: 168,
            excessHours: 8,
            holidayHours: 0,
            tripHours: 0,
            trips: [],
            taken: [],
            takenHours: 0,
            netHours: 8,
          }),
        },
      ],
      entries: [record],
      requests: [
        {
          id: "request-1",
          requesterName: '=HYPERLINK("x")',
          compensatoryDate: "2026-04-10",
          submittedAt: "2026-04-01",
          createdAt: "2026-04-01T12:00:00.000Z",
          hours: "2",
          requestedMinutes: 120,
          requestedDate: "2026-04-10",
          phase: "pending",
        },
      ],
    });

    const request = rows.find((row) => row.kind === "request");
    expect(request).toMatchObject({ balanceImpactMinutes: null, balanceAfterMinutes: null });
    expect(request?.summary).toContain("Solicitado: 2 h");
    const csv = buildCompensatoryHistoryCsv(rows);
    expect(csv.split("\r\n")[0]).toBe(
      '"Tipo","Fecha","Concepto","Detalle","Neto del período","Impacto en saldo","Saldo resultante","Registrado por","Identificador","Revisión"',
    );
    expect(csv).toContain("Trabajadas 168 h");
    expect(csv).not.toContain('{""kind""');
    expect(csv).toContain('"30/04/2026"');
    expect(csv).toContain('"8 h"');
    expect(csv).toContain("'=HYPERLINK(");
    expect(csv).toContain("Sin efecto en el saldo");
  });

  it("allows generic reversal only for an unreversed manual movement", () => {
    const manual = { id: "manual-1", kind: "debit", minutes: -60, compensatoryPeriodId: null };
    expect(canReverseCompensatoryHistoryMovement(manual, [manual])).toBe(true);
    expect(
      canReverseCompensatoryHistoryMovement(
        { ...manual, id: "consumption", kind: "request_consumption" },
        [{ ...manual, id: "consumption", kind: "request_consumption" }],
      ),
    ).toBe(false);
    expect(
      canReverseCompensatoryHistoryMovement(
        { ...manual, id: "period", compensatoryPeriodId: "period-1", periodEffect: "record" },
        [],
      ),
    ).toBe(false);
    expect(
      canReverseCompensatoryHistoryMovement({ ...manual, id: "already-reversed" }, [
        { ...manual, id: "already-reversed" },
        { id: "reversal", kind: "reversal", minutes: 60, reversesEntryId: "already-reversed" },
      ]),
    ).toBe(false);
    expect(canReverseCompensatoryHistoryMovement({ ...manual, kind: "reversal" }, [])).toBe(false);
  });

  it("shows Spanish request states and offers review only while classification is open", () => {
    expect(compensatoryRequestPhaseLabel("unclassified")).toBe("Sin resolución registrada");
    expect(compensatoryRequestPhaseLabel("pending")).toBe("Pendiente de decisión");
    expect(compensatoryRequestPhaseLabel("approved")).toBe("Aprobada · consumo programado");
    expect(compensatoryRequestActionLabel("unclassified")).toBe("Revisar solicitud");
    expect(compensatoryRequestActionLabel("pending")).toBe("Revisar solicitud");
    expect(compensatoryRequestActionLabel("consumed")).toBe("Ver solicitud");
  });
  it("classifies expired pending requests using the supplied service day only", () => {
    const request = { phase: "pending", requestedDate: "2026-11-04" };
    expect(isExpiredPendingRequest(request, "2026-11-05")).toBe(true);
    expect(isExpiredPendingRequest(request, "2026-11-04")).toBe(false);
    expect(isExpiredPendingRequest(request, "2026-11-03")).toBe(false);
    expect(isExpiredPendingRequest({ ...request, phase: "approved" }, "2026-11-05")).toBe(false);
    expect(isExpiredPendingRequest({ phase: "pending", requestedDate: null }, "2026-11-05")).toBe(
      false,
    );
    expect(isExpiredPendingRequest(request, undefined)).toBe(false);
    expect(compensatoryRequestPhaseLabel("pending", request.requestedDate, "2026-11-05")).toBe(
      "Sin resolución · Fecha vencida",
    );
    expect(compensatoryRequestActionLabel("pending", request.requestedDate, "2026-11-05")).toBe(
      "Ver solicitud",
    );
    const rows = buildCompensatoryHistoryRows({
      periods: [],
      entries: [],
      requests: [{ id: "expired", ...request }],
      serviceDay: "2026-11-05",
    });
    expect(rows[0]?.summary).toContain("Sin resolución · Fecha vencida");
    expect(rows[0]?.balanceImpactMinutes).toBeNull();
    expect(request.phase).toBe("pending");
  });
});
