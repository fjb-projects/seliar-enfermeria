import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useCallback } from "react";
import type { AccountView } from "@/components/AccountAdminList";
import { AgentAccessSection } from "@/components/AgentAccessSection";
import { AgentProfile } from "@/components/AgentProfile";
import { AgentToolDialog } from "@/components/AgentToolDialog";
import { Button } from "@/components/ui/button";
import { listAccounts } from "@/lib/accounts.functions";
import { listCompensatoryStaff } from "@/lib/compensatory-bank.functions";
import { listCompensatoryRequests } from "@/lib/compensatory-requests.functions";
import { listStaffAccountLinks } from "@/lib/staff-account-link.functions";

export const Route = createFileRoute("/admin-usuarios/$agentId")({
  loader: async ({ params }) => {
    const agents = await listCompensatoryStaff();
    const staff = agents.find((agent) => agent.id === params.agentId);
    return {
      agents,
      staff: staff ?? null,
      accounts: (await listAccounts()) as AccountView[],
      links: await listStaffAccountLinks().catch(() => null),
      requests: staff ? await listCompensatoryRequests({ data: { staffId: staff.id } }) : [],
    };
  },
  component: AgentPage,
});

function AgentPage() {
  const { session } = Route.useRouteContext();
  const { agents, staff, requests, accounts, links } = Route.useLoaderData();
  const router = useRouter();
  const refresh = useCallback(() => void router.invalidate(), [router]);
  const back = (
    <Button asChild variant="ghost" size="icon" className="size-11">
      <Link to="/admin-usuarios" aria-label="Todos los agentes" title="Todos los agentes">
        <ArrowLeft aria-hidden="true" />
      </Link>
    </Button>
  );
  return (
    <div className="space-y-4">
      {staff ? (
        <AgentProfile
          key={staff.id}
          back={back}
          staff={staff}
          requests={requests}
          onSaved={refresh}
          access={
            <AgentAccessSection
              staff={staff}
              accounts={accounts}
              links={links}
              actorId={session.user.id}
              onChanged={async () => {
                await router.invalidate({ sync: true });
                return true;
              }}
            />
          }
          actions={
            <AgentToolDialog tool="profile" agents={agents} agentId={staff.id} onSaved={refresh} />
          }
        />
      ) : (
        <div className="flex items-center gap-2">
          {back}
          <p role="alert" className="text-sm text-muted-foreground">
            No encontramos ese agente. Vuelve al listado para elegir otro.
          </p>
        </div>
      )}
    </div>
  );
}
