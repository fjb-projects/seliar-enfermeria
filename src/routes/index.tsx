import { createFileRoute, redirect } from "@tanstack/react-router";
import { ClipboardClock, LogIn } from "lucide-react";
import { HomeActions, type HomeAction } from "@/components/HomeActions";
import { HomeSheet } from "@/components/HomeSheet";
import { HomeWorkflows } from "@/components/HomeWorkflows";
import { useSeliarNavigation } from "@/components/SeliarNavigationProvider";
import { WorkflowHeader } from "@/components/WorkflowHeader";
import { navigationSessionQueryOptions } from "@/lib/navigation-query-options";

export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    const snapshot = await context.queryClient.fetchQuery(navigationSessionQueryOptions());
    if (snapshot.status === "authenticated") throw redirect({ href: "/panel" });
  },
  head: () => ({
    meta: [
      { title: "SeLIAR Enfermería" },
      {
        name: "description",
        content: "Panel operativo de los flujos de Enfermería SeLIAR.",
      },
    ],
  }),
  component: Home,
});

const guardActions: HomeAction[] = [
  {
    to: "/ingreso",
    title: "Registrar ingreso",
    hint: "Completá tus datos de ingreso",
    icon: LogIn,
  },
  {
    to: "/control-guardia",
    title: "Control de guardia",
    hint: "Ingreso, egreso e inventario",
    icon: ClipboardClock,
  },
];

function Home() {
  const navigation = useSeliarNavigation();

  if (navigation.sessionStatus === "unavailable") {
    return (
      <main className="workflow-background flex min-h-[calc(100vh-3.5rem)] items-center justify-center px-4 py-8">
        <section
          className="max-w-md space-y-3 rounded-xl bg-card p-5 text-center shadow-sm"
          aria-labelledby="session-unavailable-title"
        >
          <h1 id="session-unavailable-title" className="text-lg font-semibold">
            No se pudo verificar la sesión
          </h1>
          <p className="text-sm text-muted-foreground">Inténtalo nuevamente para continuar.</p>
          <button
            onClick={navigation.retrySession}
            className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Reintentar
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="workflow-background flex min-h-screen flex-col pb-24 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300 motion-reduce:animate-none md:min-h-[calc(100vh-3.5rem)] md:pb-0">
      <WorkflowHeader
        eyebrow=""
        title="Enfermería SeLIAR"
        description=""
        contentWidth="full"
        hideDesktopTitle
      />
      {/* The shared header is for phones; the desktop bar already shows the name. */}
      <h1 className="sr-only max-md:hidden">Enfermería SeLIAR</h1>
      <HomeActions title="Tu guardia" actions={guardActions} />
      <HomeSheet>
        <div className="mx-auto max-w-2xl">
          <HomeWorkflows />
        </div>
      </HomeSheet>
    </main>
  );
}
