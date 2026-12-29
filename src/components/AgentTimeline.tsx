import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TIMELINE_PAGE, type AgentTimelinePage } from "@/lib/agent-timeline";
import { getAgentTimeline } from "@/lib/agent-timeline.functions";
import { dayAndMonth } from "@/lib/hr-novelties";

/** Latest events of an agent from every workspace, ten at a time. */
export function AgentTimeline({
  staffId,
  initial,
}: {
  staffId: string;
  /** null when it could not be loaded. */
  initial: AgentTimelinePage | null;
}) {
  const load = useServerFn(getAgentTimeline);
  // Remembers what it was opened from, so a refresh of the page replaces the older events.
  const [older, setOlder] = useState<{ from: unknown; page: AgentTimelinePage } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const page = older?.from === initial ? older.page : initial;

  async function more() {
    if (!page) return;
    setLoading(true);
    setError(false);
    try {
      const limit = page.events.length + TIMELINE_PAGE;
      setOlder({ from: initial, page: await load({ data: { staffId, limit } }) });
    } catch {
      setError(true);
    }
    setLoading(false);
  }

  if (!page)
    return (
      <p role="alert" className="text-sm text-destructive">
        No se pudo cargar el resumen. Vuelve a abrir la ficha para reintentar.
      </p>
    );
  if (!page.events.length)
    return (
      <p className="rounded-lg border bg-card p-3 text-sm text-muted-foreground">
        Todavía no hay movimientos. Aquí aparecen sus novedades, compensatorios, cambios de guardia
        y horas.
      </p>
    );
  const year = page.events[0]!.date.slice(0, 4);
  return (
    <div className="max-w-3xl space-y-3 text-sm">
      <ol className="divide-y rounded-lg border bg-card px-3">
        {page.events.map((event) => (
          <li key={event.id} className="flex gap-3 py-3">
            <time
              dateTime={event.date}
              className="w-16 shrink-0 text-muted-foreground tabular-nums"
            >
              {dayAndMonth(event.date)}
              {!event.date.startsWith(year) && (
                <span className="block">{event.date.slice(0, 4)}</span>
              )}
            </time>
            <div className="min-w-0">
              <p className="font-semibold">{event.title}</p>
              {event.detail && <p className="break-words text-muted-foreground">{event.detail}</p>}
            </div>
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="text-destructive">
          No se pudieron cargar los anteriores. Vuelve a intentarlo.
        </p>
      )}
      {page.hasMore ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full bg-card @2xl/main:w-auto"
          disabled={loading}
          onClick={() => void more()}
        >
          {loading ? "Cargando…" : `Ver ${TIMELINE_PAGE} anteriores`}
        </Button>
      ) : (
        <p className="rounded-lg bg-card px-3 py-2 text-muted-foreground">
          No hay movimientos más antiguos.
        </p>
      )}
    </div>
  );
}
