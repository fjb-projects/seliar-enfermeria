import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { AccountAdminForm } from "@/components/AccountAdminForm";
import { AccountAdminList, type AccountView } from "@/components/AccountAdminList";
import { AdminBaseCatalog, type AdminBaseView } from "@/components/AdminBaseCatalog";
import { AdminStaffingPlan } from "@/components/AdminStaffingPlan";
import {
  AdminInstitutionCatalog,
  type AdminInstitutionView,
} from "@/components/AdminInstitutionCatalog";
import { AgentDirectory } from "@/components/AgentDirectory";
import { AgentToolDialog } from "@/components/AgentToolDialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { listAccounts } from "@/lib/accounts.functions";
import { listCompensatoryStaff } from "@/lib/compensatory-bank.functions";
import { listAdminBases } from "@/lib/efa-bases.functions";
import { listAdminInstitutions } from "@/lib/efa-institutions.functions";
import { listStaffAccountLinks } from "@/lib/staff-account-link.functions";

export const Route = createFileRoute("/admin-usuarios/")({
  loader: async () => ({
    agents: await listCompensatoryStaff(),
    // The directory stays usable if links cannot be read, e.g. before the migration runs.
    links: await listStaffAccountLinks().catch(() => null),
    accounts: (await listAccounts()) as AccountView[],
    bases: (await listAdminBases()) as AdminBaseView[],
    institutions: (await listAdminInstitutions()) as AdminInstitutionView[],
  }),
  component: AgentsPage,
});

// Panels stay mounted so a half-filled form survives switching tabs.
const panelClass = "mt-3 space-y-4 data-[state=inactive]:hidden";

function AgentsPage() {
  const { session } = Route.useRouteContext();
  const data = Route.useLoaderData();
  const router = useRouter();
  const refreshAgents = useCallback(() => void router.invalidate(), [router]);
  // Read from loader data so access badges follow changes made in an agent panel.
  const accounts = data.accounts;
  async function reload() {
    await router.invalidate({ sync: true });
    return true;
  }
  const links = data.links ?? [];
  const unlinked = accounts.filter((account) => !links.some((link) => link.userId === account.id));
  const access = Object.fromEntries(
    links.map((link) => [
      link.staffId,
      accounts.find((account) => account.id === link.userId)?.isActive
        ? ("active" as const)
        : ("disabled" as const),
    ]),
  );
  return (
    <div className="space-y-3">
      <h2 className="text-xl font-semibold">Agentes y accesos</h2>
      <Tabs defaultValue="agents">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="agents" className="min-h-10">
            Agentes
          </TabsTrigger>
          <TabsTrigger value="accounts" className="min-h-10">
            {data.links ? "Cuentas sin agente" : "Cuentas de acceso"}
          </TabsTrigger>
          <TabsTrigger value="catalogs" className="min-h-10">
            Catálogos EFA
          </TabsTrigger>
        </TabsList>
        <TabsContent value="agents" forceMount className={panelClass}>
          <AgentDirectory
            agents={data.agents}
            access={access}
            actions={<AgentToolDialog tool="create" agents={data.agents} onSaved={refreshAgents} />}
          />
        </TabsContent>
        <TabsContent value="accounts" forceMount className={panelClass}>
          <details className="rounded-lg border bg-card">
            <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold">
              Crear una cuenta sin agente
            </summary>
            <div className="px-4 pb-4">
              <AccountAdminForm
                onCreated={async () => {
                  await reload();
                }}
              />
            </div>
          </details>
          <AccountAdminList accounts={unlinked} onReload={reload} actorId={session.user.id} />
        </TabsContent>
        <TabsContent value="catalogs" forceMount className={panelClass}>
          <AdminInstitutionCatalog initialInstitutions={data.institutions} />
          <AdminBaseCatalog initialBases={data.bases} />
          <AdminStaffingPlan bases={data.bases} />
        </TabsContent>
      </Tabs>
      <Button asChild variant="outline" className="min-h-11">
        <a href="/panel">Volver al panel</a>
      </Button>
    </div>
  );
}
