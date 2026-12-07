import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useCallback } from "react";
import { AgentProfile } from "@/components/AgentProfile";
import { AgentToolDialog } from "@/components/AgentToolDialog";
import { Button } from "@/components/ui/button";
import { listCompensatoryStaff } from "@/lib/compensatory-bank.functions";
import { listCompensatoryRequests } from "@/lib/compensatory-requests.functions";

export const Route = createFileRoute("/admin-usuarios/$agentId")({
  loader: async ({ params }) => {
    const agents = await listCompensatoryStaff();
    const staff = agents.find((agent) => agent.id === params.agentId);
    return {
      agents,
      staff: staff ?? null,
      requests: staff ? await listCompensatoryRequests({ data: { staffId: staff.id } }) : [],
    };
  },
  component: AgentPage,
});

function AgentPage() {
  const { agents, staff, requests } = Route.useLoaderData();
  const router = useRouter();
  const refresh = useCallback(() => void router.invalidate(), [router]);
  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" className="min-h-11 px-2">
        <Link to="/admin-usuarios">
          <ArrowLeft aria-hidden="true" />
          Todos los agentes
        </Link>
      </Button>
      {staff ? (
        <AgentProfile
          key={staff.id}
          staff={staff}
          requests={requests}
          onSaved={refresh}
          actions={
            <AgentToolDialog tool="profile" agents={agents} agentId={staff.id} onSaved={refresh} />
          }
        />
      ) : (
        <p role="alert" className="text-sm text-muted-foreground">
          No encontramos ese agente. Vuelve al listado para elegir otro.
        </p>
      )}
    </div>
  );
}
