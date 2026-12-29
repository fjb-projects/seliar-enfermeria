import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useCallback } from "react";
import type { AccountView } from "@/components/AccountAdminList";
import { AgentAccessSection } from "@/components/AgentAccessSection";
import { AgentHrNovelties } from "@/components/AgentHrNovelties";
import { AgentProfile } from "@/components/AgentProfile";
import { AgentReplacementHours } from "@/components/AgentReplacementHours";
import { AgentShiftChanges } from "@/components/AgentShiftChanges";
import { AgentTimeline } from "@/components/AgentTimeline";
import { AgentToolDialog } from "@/components/AgentToolDialog";
import { Button } from "@/components/ui/button";
import { listAccounts } from "@/lib/accounts.functions";
import { agentShiftChanges } from "@/lib/agent-shift-changes";
import { TIMELINE_PAGE } from "@/lib/agent-timeline";
import { getAgentTimeline } from "@/lib/agent-timeline.functions";
import { listCompensatoryStaff } from "@/lib/compensatory-bank.functions";
import { listCompensatoryRequests } from "@/lib/compensatory-requests.functions";
import { isReplacement } from "@/lib/compensatory-revista";
import { getStaffHrNovelties } from "@/lib/hr-novelties.functions";
import { getAgentReplacementHours } from "@/lib/replacement-hours.functions";
import { getShiftChangeWorkspace } from "@/lib/shift-change-coordination.functions";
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
      // A failure here must not take down the rest of the profile.
      shiftChanges: staff
        ? await getShiftChangeWorkspace().then(
            (workspace) => agentShiftChanges(workspace, staff.id),
            () => null,
          )
        : null,
      replacement: staff
        ? await getAgentReplacementHours({ data: { staffId: staff.id } }).catch(() => null)
        : null,
      timeline: staff
        ? await getAgentTimeline({ data: { staffId: staff.id, limit: TIMELINE_PAGE } }).catch(
            () => null,
          )
        : null,
      novelties: staff
        ? await getStaffHrNovelties({ data: { staffId: staff.id } }).catch(() => null)
        : null,
    };
  },
  component: AgentPage,
});

function AgentPage() {
  const { session } = Route.useRouteContext();
  const {
    agents,
    staff,
    requests,
    shiftChanges,
    replacement,
    timeline,
    novelties,
    accounts,
    links,
  } = Route.useLoaderData();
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
          summary={<AgentTimeline staffId={staff.id} initial={timeline} />}
          novelties={
            <AgentHrNovelties
              agent={staff}
              data={novelties}
              onSaved={() => router.invalidate({ sync: true })}
            />
          }
          shiftChanges={<AgentShiftChanges staffId={staff.id} data={shiftChanges} />}
          replacement={
            // The record stays visible if the agent stops being a reemplazante.
            isReplacement(staff.employmentStatus) || replacement?.entries.length ? (
              <AgentReplacementHours staff={staff} data={replacement} onSaved={refresh} />
            ) : undefined
          }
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
