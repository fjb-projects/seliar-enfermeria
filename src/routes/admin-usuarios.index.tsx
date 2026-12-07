import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";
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
const panelClass = "mt-4 space-y-6 data-[state=inactive]:hidden";

function AgentsPage() {
  const { session } = Route.useRouteContext();
  const data = Route.useLoaderData();
  const [accounts, setAccounts] = useState<AccountView[]>(data.accounts);
  const [error, setError] = useState("");
  const router = useRouter();
  const refreshAgents = useCallback(() => void router.invalidate(), [router]);
  async function reload(): Promise<boolean> {
    try {
      setAccounts((await listAccounts()) as AccountView[]);
      setError("");
      return true;
    } catch {
      setError("No se pudo actualizar la lista. Comprueba tu sesión e inténtalo nuevamente.");
      return false;
    }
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
    <div className="space-y-4">
      <header>
        <h2 className="text-2xl font-semibold">Agentes y accesos</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Consulta cada agente y administra las cuentas de la plataforma.
        </p>
      </header>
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
          <AgentToolDialog tool="create" agents={data.agents} onSaved={refreshAgents} />
          <AgentDirectory agents={data.agents} access={access} />
        </TabsContent>
        <TabsContent value="accounts" forceMount className={panelClass}>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <AccountAdminForm
            onCreated={async () => {
              await reload();
            }}
          />
          <AccountAdminList accounts={unlinked} onReload={reload} actorId={session.user.id} />
        </TabsContent>
        <TabsContent value="catalogs" forceMount className={panelClass}>
          <AdminInstitutionCatalog initialInstitutions={data.institutions} />
          <AdminBaseCatalog initialBases={data.bases} />
          <AdminStaffingPlan bases={data.bases} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
