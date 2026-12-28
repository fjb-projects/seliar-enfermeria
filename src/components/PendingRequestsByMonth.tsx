import { Button } from "@/components/ui/button";

export type PendingRequestItem = {
  id: string;
  name: string;
  requestedDate?: string | null | undefined;
  compensatoryDate: string;
  hoursLabel: string;
};

const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const requestDay = (request: PendingRequestItem) =>
  request.requestedDate ?? request.compensatoryDate;

function shortDayLabel(day: string) {
  const [, year, month, date] = ISO_DAY.exec(day) ?? [];
  if (!year || !month || !date) return day;
  const weekday = new Date(Date.UTC(Number(year), Number(month) - 1, Number(date))).getUTCDay();
  return `${WEEKDAYS[weekday]} ${date} ${MONTHS[Number(month) - 1]?.slice(0, 3).toLowerCase()}`;
}

function monthLabel(key: string) {
  const [year, month] = key.split("-");
  return key ? `${MONTHS[Number(month) - 1]} ${year}` : "Sin fecha";
}

/** Groups by month, keeping the current month visible even when it has no requests. */
function groupByMonth(requests: PendingRequestItem[], currentMonth: string | undefined) {
  const groups = new Map<string, PendingRequestItem[]>();
  if (currentMonth) groups.set(currentMonth, []);
  for (const request of [...requests].sort((a, b) => requestDay(a).localeCompare(requestDay(b)))) {
    const day = requestDay(request);
    const key = ISO_DAY.test(day) ? day.slice(0, 7) : "";
    groups.set(key, [...(groups.get(key) ?? []), request]);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b));
}

export function PendingRequestsByMonth({
  requests,
  serviceDay,
  disabled,
  onOpen,
}: {
  requests: PendingRequestItem[];
  serviceDay?: string | undefined;
  disabled?: boolean;
  onOpen: (id: string) => void;
}) {
  if (!requests.length)
    return (
      <p className="py-6 text-sm text-muted-foreground">
        No hay solicitudes pendientes de decisión.
      </p>
    );
  const currentMonth = serviceDay?.slice(0, 7);

  return (
    <div className="space-y-4">
      {groupByMonth(requests, currentMonth).map(([key, items]) => {
        const current = key === currentMonth;
        return (
          <section key={key} aria-labelledby={`pending-month-${key}`}>
            <h3 id={`pending-month-${key}`} className="mb-1 text-sm font-semibold">
              {monthLabel(key)}
              <span className="font-normal text-muted-foreground">
                {current && " · mes vigente"}
                {items.length > 0 &&
                  ` · ${items.length} ${items.length === 1 ? "pedido" : "pedidos"}`}
              </span>
            </h3>
            {items.length ? (
              <div className="divide-y overflow-hidden rounded-lg border">
                {items.map((request) => (
                  <article
                    key={request.id}
                    className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-l-4 px-3 py-3 min-[621px]:grid-cols-[7.5rem_4.5rem_minmax(0,1fr)_auto] ${current ? "border-l-warning bg-warning-soft" : "border-l-primary bg-card"}`}
                  >
                    <div className="flex items-baseline gap-3 min-[621px]:contents">
                      <p className="whitespace-nowrap text-lg font-semibold tabular-nums">
                        <time dateTime={requestDay(request)}>
                          {shortDayLabel(requestDay(request))}
                        </time>
                      </p>
                      <p className="whitespace-nowrap text-lg font-bold tabular-nums">
                        {request.hoursLabel}
                      </p>
                    </div>
                    <p className="col-start-1 row-start-2 break-words text-base font-semibold min-[621px]:col-start-auto min-[621px]:row-start-auto">
                      {request.name}
                    </p>
                    <Button
                      type="button"
                      className="col-start-2 row-span-2 row-start-1 min-h-11 min-[621px]:col-start-auto min-[621px]:row-span-1 min-[621px]:row-start-auto"
                      disabled={disabled}
                      onClick={() => onOpen(request.id)}
                    >
                      Revisar
                    </Button>
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Sin pedidos pendientes este mes.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
