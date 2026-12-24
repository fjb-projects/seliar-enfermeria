import { Link } from "@tanstack/react-router";
import { HomeActions } from "@/components/HomeActions";
import { Button } from "@/components/ui/button";
import { getEfaPanelQuickActions, type EfaPanelQuickAction } from "@/lib/efa-panel-quick-actions";

export type EfaPanelSummary = {
  canWrite: boolean;
  isAdmin: boolean;
  openGuard: {
    startedAt: string;
    baseCount: number;
    activeEpisodeCount: number;
  } | null;
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Signed-in home actions; the news and the rest of the page are the route's. */
export function EfaPanelHome({ summary }: { summary: EfaPanelSummary }) {
  const { canWrite, isAdmin, openGuard } = summary;
  const quickActions = getEfaPanelQuickActions(summary);
  const action = (id: EfaPanelQuickAction["id"]) => {
    const { to, label, icon } = quickActions.find((item) => item.id === id)!;
    return { to: to as "/guardia-efa" | "/episodios-efa", title: label, icon };
  };
  const admin = isAdmin && (
    <nav aria-label="Administración" className="flex flex-wrap justify-center gap-2">
      {quickActions
        .filter(({ id }) => id === "manage-accounts" || (id === "manage-guard" && !openGuard))
        .map(({ id, to, label }) => (
          <Button key={id} asChild variant="outline" className="min-h-11 bg-card">
            <Link to={to}>{label}</Link>
          </Button>
        ))}
    </nav>
  );

  if (!canWrite)
    return (
      <HomeActions
        title="Consulta de tu actividad"
        description="Solo consulta"
        actions={[action("consult-guards")]}
      >
        <p className="rounded-xl bg-card px-4 py-3 text-sm text-card-foreground">
          Tu cuenta está activa, pero hoy no cuenta con permisos de escritura EFA. Puedes consultar
          el historial de tus guardias.
        </p>
        {admin}
      </HomeActions>
    );

  if (openGuard)
    return (
      <HomeActions
        title="Guardia EFA abierta"
        description={`${plural(openGuard.baseCount, "base seleccionada", "bases seleccionadas")} · ${plural(openGuard.activeEpisodeCount, "atención activa", "atenciones activas")}`}
        actions={[action("continue-episodes"), action("manage-guard")]}
      >
        {admin}
      </HomeActions>
    );

  return (
    <HomeActions title="Tu próxima guardia EFA" actions={[action("start-guard")]}>
      <ol className="list-decimal space-y-1 rounded-xl bg-card py-3 pl-9 pr-4 text-sm text-card-foreground">
        <li>Inicia tu guardia.</li>
        <li>Selecciona las bases que cubrirás, si corresponde.</li>
        <li>Registra cada atención.</li>
      </ol>
      {admin}
    </HomeActions>
  );
}
