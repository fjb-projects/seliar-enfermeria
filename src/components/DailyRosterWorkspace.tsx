import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, CircleAlert } from "lucide-react";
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
  voidRosterActivity,
} from "@/lib/daily-roster.functions";
import type { RosterDayView, RosterMonthView } from "@/lib/daily-roster.server";
import type { TripRequest } from "@/components/DailyRosterActivities";
import { addOperationalDays } from "@/lib/efa-staffing-plan.date";
import { cn } from "@/lib/utils";

const defaultApi = {
  getDay: getRosterDay,
  getMonth: getRosterMonth,
  savePlan: saveRosterPlan,
  confirmDay: confirmRosterDay,
  saveActivity: saveRosterActivity,
  voidActivity: voidRosterActivity,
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
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [pane, setPane] = useState<"roster" | "activities">("roster");
  const [tripRequest, setTripRequest] = useState<TripRequest | null>(null);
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
  const activeActivities = day?.activities.filter((item) => item.status === "active") ?? [];
  const dayStaff = day?.roster
    ? (day.roster.status === "confirmed" ? day.roster.worked : day.roster.planned).map(
        (entry) => entry.staffId,
      )
    : [];

  function openTrip(staffId: string) {
    setPane("activities");
    setTripRequest((current) => ({ staffId, seq: (current?.seq ?? 0) + 1 }));
  }

  // The live region stays mounted, so screen readers announce every result wherever it is shown.
  const announcement = (
    <p role="status" className="sr-only">
      {saved}
    </p>
  );
  const feedback = (
    <>
      {saved && (
        <span aria-hidden="true" className="text-sm font-medium">
          {saved}
        </span>
      )}
      {error && (
        <span role="alert" className="text-sm font-medium text-destructive">
          {error}
        </span>
      )}
    </>
  );

  const dateNav = (
    <div className="flex flex-wrap items-center gap-1 max-sm:order-3 max-sm:w-full">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 max-sm:w-9"
        aria-label="Día anterior"
        disabled={busy}
        onClick={() => void openDate(addOperationalDays(date, -1))}
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
      </Button>
      <label htmlFor="roster-date" className="sr-only">
        Fecha de la guardia
      </label>
      <Input
        id="roster-date"
        type="date"
        className="min-h-11 w-40 tabular-nums max-sm:px-2"
        value={date}
        disabled={busy}
        onChange={(event) => void openDate(event.currentTarget.value)}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 max-sm:w-9"
        aria-label="Día siguiente"
        disabled={busy}
        onClick={() => void openDate(addOperationalDays(date, 1))}
      >
        <ChevronRight aria-hidden="true" className="size-4" />
      </Button>
      {date !== tomorrow && (
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 max-sm:px-2"
          disabled={busy}
          onClick={() => void openDate(tomorrow)}
        >
          <span className="sm:hidden">Mañana</span>
          <span className="max-sm:hidden">Ir a mañana</span>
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
  );

  return (
    <section
      aria-labelledby="daily-roster-heading"
      data-hide-calm-backdrop=""
      className={cn(
        "space-y-4 max-md:rounded-xl max-md:bg-background max-md:p-3",
        // Secondary buttons stay quiet here, so each step has a single filled action.
        "[&_button.bg-indigo-400]:bg-background [&_button.bg-indigo-400]:shadow-none [&_button.bg-indigo-400:hover]:bg-accent",
      )}
    >
      {announcement}
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 id="daily-roster-heading" className="text-xl font-semibold max-sm:order-1">
            Parte diario
          </h2>
          {tab === "day" && dateNav}
          {month.notices.length > 0 && (
            <details
              className="relative max-sm:order-2 max-sm:ml-auto"
              open={noticesOpen}
              onToggle={(event) => setNoticesOpen(event.currentTarget.open)}
            >
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-accent [&::-webkit-details-marker]:hidden">
                <CircleAlert aria-hidden="true" className="size-4 text-amber-600" />
                <span>
                  {month.notices.length} para revisar
                  <span className="max-sm:sr-only"> en {monthLabel}</span>
                </span>
              </summary>
              <ul className="absolute left-0 z-30 mt-1 w-[min(32rem,calc(100vw-2rem))] max-sm:left-auto max-sm:right-0 divide-y rounded-lg border bg-popover text-sm text-popover-foreground shadow-lg">
                {month.notices.map((item, index) => (
                  <li key={index} className="flex flex-wrap items-center gap-x-3 px-4 py-1.5">
                    <span className="min-w-0 flex-1">{describeNotice(item, name)}</span>
                    {"date" in item && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11"
                        disabled={busy}
                        onClick={() => {
                          setNoticesOpen(false);
                          void openDate(item.date);
                        }}
                      >
                        Abrir el {formatDay(item.date)}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <TabsList className="h-auto flex-wrap justify-start max-sm:order-4 max-sm:grid max-sm:w-full max-sm:grid-cols-4 lg:ml-auto">
            <TabsTrigger value="day" className="min-h-11">
              Día
            </TabsTrigger>
            <TabsTrigger value="month" className="min-h-11">
              <span className="sm:hidden">Mes</span>
              <span className="max-sm:hidden">Acumulado del mes</span>
            </TabsTrigger>
            <TabsTrigger value="closing" className="min-h-11">
              <span className="sm:hidden">Cierre</span>
              <span className="max-sm:hidden">Cierre de mes</span>
            </TabsTrigger>
            <TabsTrigger value="settings" className="min-h-11">
              Feriados
            </TabsTrigger>
          </TabsList>
        </header>

        {tab !== "day" && (saved || error) && <p className="flex flex-wrap gap-3">{feedback}</p>}

        {/* Kept mounted so that looking at the month does not drop unsaved rows. */}
        <TabsContent value="day" forceMount className="mt-0 data-[state=inactive]:hidden">
          {day?.date === date ? (
            <div className="space-y-4">
              <div
                role="group"
                aria-label="Mostrar"
                className="inline-flex rounded-lg bg-muted p-1 @min-[70rem]/main:hidden"
              >
                {(
                  [
                    ["roster", "Parte"],
                    ["activities", `Viajes y eventos (${activeActivities.length})`],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={pane === value}
                    className={cn(
                      "min-h-11 rounded-md px-4 text-sm font-medium text-muted-foreground",
                      pane === value && "bg-background text-foreground shadow-sm",
                    )}
                    onClick={() => setPane(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {/* Side by side when the area is wide. Narrower, the switch above shows one pane at a time,
                  so the trips are never far below a long roster. */}
              <div className="grid items-start gap-6 @min-[70rem]/main:grid-cols-[minmax(0,1fr)_18rem]">
                <div
                  className={cn(
                    "@container/roster min-w-0",
                    pane !== "roster" && "@max-[70rem]/main:hidden",
                  )}
                >
                  <DailyRosterDay
                    key={`${date}:${day.roster?.version ?? 0}`}
                    day={day}
                    today={month.today}
                    staff={month.staff}
                    units={month.units}
                    name={name}
                    api={api}
                    busy={busy}
                    run={run}
                    feedback={feedback}
                    onDirty={setRosterDirty}
                    onTrip={openTrip}
                  />
                </div>
                <aside
                  aria-label="Viajes y eventos"
                  className={cn(
                    "@container/activities min-w-0 @min-[70rem]/main:sticky @min-[70rem]/main:top-4",
                    pane !== "activities" && "@max-[70rem]/main:hidden",
                  )}
                >
                  <DailyRosterActivities
                    key={`activities:${date}`}
                    date={date}
                    activities={day.activities}
                    tripPlaces={month.tripPlaces}
                    staff={month.staff}
                    dayStaff={dayStaff}
                    request={tripRequest}
                    name={name}
                    api={api}
                    busy={busy}
                    run={run}
                    onDirty={setActivityDirty}
                  />
                </aside>
              </div>
            </div>
          ) : (
            <div className="space-y-3 py-8">
              <p className="text-sm text-muted-foreground">
                {error ? "Este día no se cargó." : "Cargando el día…"}
              </p>
              {error && (
                <>
                  <p role="alert" className="text-sm font-medium text-destructive">
                    {error}
                  </p>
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
                </>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="month" className="mt-0">
          <DailyRosterMonth
            view={month}
            name={name}
            busy={busy}
            onOpenMonth={(year, value) => void openMonth(year, value)}
          />
        </TabsContent>

        {/* Kept mounted so that opening a date does not drop the typed hours. */}
        <TabsContent value="closing" forceMount className="mt-0 data-[state=inactive]:hidden">
          <DailyRosterClosing
            today={month.today}
            active={tab === "closing"}
            api={api}
            onOpenDate={(target) => void openDate(target)}
            onBusyChange={setBusy}
          />
        </TabsContent>

        <TabsContent value="settings" className="mt-0">
          <DailyRosterSettings view={month} api={api} busy={busy} run={run} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
