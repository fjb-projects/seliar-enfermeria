import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DailyRosterActivities } from "@/components/DailyRosterActivities";
import { DailyRosterClosing } from "@/components/DailyRosterClosing";
import { DailyRosterDay } from "@/components/DailyRosterDay";
import { DailyRosterMonth } from "@/components/DailyRosterMonth";
import { DailyRosterSettings } from "@/components/DailyRosterSettings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getWorkflowOperation, type WorkflowOperation } from "@/lib/compensatory-hours-workflow";
import { reverseCompensatoryPeriod } from "@/lib/compensatory-period.functions";
import { describeNotice, formatDay } from "@/lib/daily-roster-draft";
import {
  addCalendarHoliday,
  closeRosterAgentMonth,
  confirmRosterDay,
  getRosterClosing,
  getRosterDay,
  getRosterMonth,
  removeCalendarHoliday,
  saveRosterActivity,
  saveRosterPlan,
  saveTripDestination,
  voidRosterActivity,
} from "@/lib/daily-roster.functions";
import type { RosterDayView, RosterMonthView } from "@/lib/daily-roster.server";
import { addOperationalDays } from "@/lib/efa-staffing-plan.date";

const defaultApi = {
  getDay: getRosterDay,
  getMonth: getRosterMonth,
  savePlan: saveRosterPlan,
  confirmDay: confirmRosterDay,
  saveActivity: saveRosterActivity,
  voidActivity: voidRosterActivity,
  saveDestination: saveTripDestination,
  addHoliday: addCalendarHoliday,
  removeHoliday: removeCalendarHoliday,
  getClosing: getRosterClosing,
  closeMonth: closeRosterAgentMonth,
  reversePeriod: reverseCompensatoryPeriod,
};
export type DailyRosterApi = typeof defaultApi;

/** Runs one write, reports its result and reloads the data. Resolves to true when it was saved. */
export type RunWrite = (
  action: string,
  payload: Record<string, unknown>,
  send: (clientOperationId: string) => Promise<unknown>,
  done: string,
) => Promise<boolean>;

const message = (cause: unknown, fallback: string) =>
  cause instanceof Error && cause.message ? cause.message : fallback;

export function DailyRosterWorkspace({
  initialMonth,
  initialDay = null,
}: {
  initialMonth: RosterMonthView;
  initialDay?: RosterDayView | null;
}) {
  const api = defaultApi;
  const [month, setMonth] = useState(initialMonth);
  const [date, setDate] = useState(initialDay?.date ?? addOperationalDays(initialMonth.today, 1));
  const [day, setDay] = useState<RosterDayView | null>(initialDay);
  const [tab, setTab] = useState("day");
  const [rosterDirty, setRosterDirty] = useState(false);
  const [activityDirty, setActivityDirty] = useState(false);
  const dirty = rosterDirty || activityDirty;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const operations = useRef(new Map<string, WorkflowOperation>());
  const requestedDate = useRef("");
  const requestedMonth = useRef({ year: initialMonth.year, month: initialMonth.month });
  const shownMonth = useRef(requestedMonth.current);

  const names = useMemo(
    () => new Map(month.staff.map((item) => [item.id, item.name])),
    [month.staff],
  );
  const name = useCallback((id: string) => names.get(id) ?? "Agente sin ficha", [names]);

  const loadDay = useCallback(
    async (target: string, keepRoster = false) => {
      requestedDate.current = target;
      const result = await api.getDay({ data: { date: target } });
      // A slower answer for a date that is no longer open must not replace the current one.
      if (requestedDate.current !== target) return;
      // Rows being edited stay on the version they started from, so a change by somebody else
      // shows up as a conflict when saving instead of silently replacing them.
      setDay((current) =>
        keepRoster && current?.date === target ? { ...result, roster: current.roster } : result,
      );
    },
    [api],
  );
  const loadMonth = useCallback(
    async (year: number, value: number) => {
      const target = { year, month: value };
      requestedMonth.current = target;
      try {
        const result = await api.getMonth({ data: target });
        if (requestedMonth.current !== target) return;
        shownMonth.current = target;
        setMonth(result);
      } catch (cause) {
        if (requestedMonth.current !== target) return;
        requestedMonth.current = shownMonth.current;
        throw cause;
      }
    },
    [api],
  );

  const openDay = useCallback(
    (target: string) => {
      loadDay(target).catch((cause: unknown) => {
        if (requestedDate.current === target)
          setError(message(cause, "No se pudo cargar el día. Intentá de nuevo."));
      });
    },
    [loadDay],
  );
  useEffect(() => {
    if (day?.date !== date) openDay(date);
  }, [date, day, openDay]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function openMonth(year: number, value: number) {
    setError("");
    try {
      await loadMonth(year, value);
    } catch (cause) {
      setError(message(cause, "No se pudo cargar el mes. Intentá de nuevo."));
    }
  }

  async function openDate(next: string) {
    setTab("day");
    if (!next || next === date) return;
    if (dirty && !window.confirm("Hay cambios sin guardar en este día. ¿Querés descartarlos?"))
      return;
    setError("");
    setSaved("");
    setRosterDirty(false);
    setActivityDirty(false);
    setDay(null);
    setDate(next);
    const [year, value] = next.split("-").map(Number);
    const shown = requestedMonth.current;
    if (year !== shown.year || value !== shown.month) await openMonth(year!, value!);
  }

  const run: RunWrite = async (action, payload, send, done) => {
    // Retrying the same data reuses the key, so a lost answer never duplicates the record.
    const operation = getWorkflowOperation(operations.current.get(action) ?? null, payload, () =>
      crypto.randomUUID(),
    );
    operations.current.set(action, operation);
    setBusy(true);
    setError("");
    setSaved("");
    try {
      await send(operation.id);
    } catch (cause) {
      setError(message(cause, "No se pudo guardar. Intentá de nuevo."));
      setBusy(false);
      return false;
    }
    operations.current.delete(action);
    setSaved(done);
    try {
      const keepRoster = rosterDirty && action !== "plan" && action !== "confirm";
      const shown = requestedMonth.current;
      await Promise.all([loadDay(date, keepRoster), loadMonth(shown.year, shown.month)]);
    } catch {
      setError("Los datos se guardaron, pero no se pudo actualizar la pantalla. Recargala.");
    }
    setBusy(false);
    return true;
  };

  const tomorrow = addOperationalDays(month.today, 1);
  const unconfirmed = month.notices.flatMap((item) =>
    item.kind === "unconfirmed" ? [item.date] : [],
  )[0];
  const monthLabel = `${String(month.month).padStart(2, "0")}/${month.year}`;

  return (
    // On phones the area has a colored background, which makes the secondary text unreadable.
    <section
      aria-labelledby="daily-roster-heading"
      className="space-y-5 max-md:rounded-xl max-md:bg-background max-md:p-3"
    >
      <header>
        <h2 id="daily-roster-heading" className="text-xl font-semibold">
          Parte diario
        </h2>
        <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">
          Cargá la planificación de mañana y confirmá lo trabajado cuando termina la guardia. Solo
          lo confirmado suma al acumulado.
        </p>
      </header>

      {month.notices.length > 0 && (
        <details className="rounded-lg border bg-card" open={month.notices.length <= 5}>
          <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold">
            Para revisar en {monthLabel}: {month.notices.length}
          </summary>
          <ul className="divide-y border-t text-sm">
            {month.notices.map((item, index) => (
              <li key={index} className="flex flex-wrap items-center gap-x-3 px-4 py-1.5">
                <span className="min-w-0 flex-1">{describeNotice(item, name)}</span>
                {"date" in item && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-11"
                    disabled={busy}
                    onClick={() => void openDate(item.date)}
                  >
                    Abrir el {formatDay(item.date)}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      <p role="status" className={saved ? "text-sm font-medium" : "sr-only"}>
        {saved}
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="day" className="min-h-11">
            Día
          </TabsTrigger>
          <TabsTrigger value="month" className="min-h-11">
            Acumulado del mes
          </TabsTrigger>
          <TabsTrigger value="closing" className="min-h-11">
            Cierre de mes
          </TabsTrigger>
          <TabsTrigger value="settings" className="min-h-11">
            Feriados y destinos
          </TabsTrigger>
        </TabsList>

        {/* Kept mounted so that looking at the month does not drop unsaved rows. */}
        <TabsContent value="day" forceMount className="space-y-8 pt-3 data-[state=inactive]:hidden">
          <div className="flex flex-wrap items-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11"
              aria-label="Día anterior"
              disabled={busy}
              onClick={() => void openDate(addOperationalDays(date, -1))}
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </Button>
            <div className="space-y-1.5">
              <label htmlFor="roster-date" className="text-sm font-medium">
                Fecha de la guardia
              </label>
              <Input
                id="roster-date"
                type="date"
                className="min-h-11 w-44"
                value={date}
                disabled={busy}
                onChange={(event) => void openDate(event.currentTarget.value)}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11"
              aria-label="Día siguiente"
              disabled={busy}
              onClick={() => void openDate(addOperationalDays(date, 1))}
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
            {date !== tomorrow && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={busy}
                onClick={() => void openDate(tomorrow)}
              >
                Ir a mañana
              </Button>
            )}
            {unconfirmed && unconfirmed !== date && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={busy}
                onClick={() => void openDate(unconfirmed)}
              >
                Confirmar el {formatDay(unconfirmed)}
              </Button>
            )}
          </div>

          {day?.date === date ? (
            <>
              <DailyRosterDay
                key={`${date}:${day.roster?.version ?? 0}`}
                day={day}
                today={month.today}
                staff={month.staff}
                name={name}
                api={api}
                busy={busy}
                run={run}
                onDirty={setRosterDirty}
              />
              <DailyRosterActivities
                key={`activities:${date}`}
                date={date}
                activities={day.activities}
                destinations={month.destinations}
                staff={month.staff}
                name={name}
                api={api}
                busy={busy}
                run={run}
                onDirty={setActivityDirty}
              />
            </>
          ) : (
            <div className="space-y-3 py-8">
              <p role="status" className="text-sm text-muted-foreground">
                {error ? "Este día no se cargó." : "Cargando el día…"}
              </p>
              {error && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => {
                    setError("");
                    openDay(date);
                  }}
                >
                  Reintentar
                </Button>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="month" className="pt-3">
          <DailyRosterMonth
            view={month}
            name={name}
            busy={busy}
            onOpenMonth={(year, value) => void openMonth(year, value)}
          />
        </TabsContent>

        {/* Kept mounted so that opening a date does not drop the typed hours. */}
        <TabsContent value="closing" forceMount className="pt-3 data-[state=inactive]:hidden">
          <DailyRosterClosing
            today={month.today}
            active={tab === "closing"}
            api={api}
            onOpenDate={(target) => void openDate(target)}
            onBusyChange={setBusy}
          />
        </TabsContent>

        <TabsContent value="settings" className="pt-3">
          <DailyRosterSettings view={month} api={api} busy={busy} run={run} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
