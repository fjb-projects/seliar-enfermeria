import { createFileRoute, redirect } from "@tanstack/react-router";
import { PrivateAccountShell, type PrivateSession } from "@/components/PrivateAccountShell";
import { EfaPanelHome, type EfaPanelSummary } from "@/components/EfaPanelHome";
import { HomeSheet } from "@/components/HomeSheet";
import { HomeWorkflows } from "@/components/HomeWorkflows";
import { HomeNews } from "@/components/News";
import { SessionLoadError } from "@/components/SessionLoadError";
import {
  efaPanelSummaryQueryOptions,
  navigationSessionQueryOptions,
} from "@/lib/navigation-query-options";
import { getNewsFront } from "@/lib/news.functions";

export const Route = createFileRoute("/panel")({
  errorComponent: SessionLoadError,
  beforeLoad: async ({ context }) => {
    const snapshot = await context.queryClient.fetchQuery(navigationSessionQueryOptions());
    if (snapshot.status === "unavailable") throw new Error("Session could not be verified");
    if (snapshot.status === "anonymous") throw redirect({ href: "/login?returnTo=%2Fpanel" });
    return { session: snapshot.session as PrivateSession };
  },
  loader: async ({ context }) => {
    const { session } = context as typeof context & { session: PrivateSession };
    const [summary, news] = await Promise.all([
      context.queryClient.fetchQuery(efaPanelSummaryQueryOptions(session.user.id)),
      // The panel works without its news.
      getNewsFront().catch(() => null),
    ]);
    return { summary: summary as EfaPanelSummary, news };
  },
  component: PanelPage,
});

function PanelPage() {
  const { session } = Route.useRouteContext();
  const { summary, news } = Route.useLoaderData();
  return (
    <PrivateAccountShell
      session={session}
      title="Enfermería SeLIAR"
      description=""
      eyebrow=""
      contentWidth="full"
      compactLayout
    >
      <div className="flex flex-col">
        <h1 className="sr-only max-md:hidden">Enfermería SeLIAR</h1>
        <EfaPanelHome summary={summary} />
        <HomeSheet>
          <HomeNews front={news}>
            <HomeWorkflows />
          </HomeNews>
        </HomeSheet>
      </div>
    </PrivateAccountShell>
  );
}
