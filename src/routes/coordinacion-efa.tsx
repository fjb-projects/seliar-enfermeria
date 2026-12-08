import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { AdminBaseCatalog, type AdminBaseView } from "@/components/AdminBaseCatalog";
import {
  AdminInstitutionCatalog,
  type AdminInstitutionView,
} from "@/components/AdminInstitutionCatalog";
import { AdminStaffingPlan } from "@/components/AdminStaffingPlan";
import { CoordinationAdminLayout } from "@/components/CoordinationAdminLayout";
import { EfaCoordinationPanel } from "@/components/EfaCoordinationPanel";
import { PrivateAccountShell, type PrivateSession } from "@/components/PrivateAccountShell";
import { SessionLoadError } from "@/components/SessionLoadError";
import { listAdminBases } from "@/lib/efa-bases.functions";
import { validateCoordinationSearch } from "@/lib/efa-coordination-filters";
import {
  listEfaGuardOversight,
  type EfaOversightGuardView,
} from "@/lib/efa-guard-oversight.functions";
import { listAdminInstitutions } from "@/lib/efa-institutions.functions";
import {
  navigationSessionQueryOptions,
  type NavigationSessionSnapshot,
} from "@/lib/navigation-query-options";
import { isAdministrator } from "@/lib/private-ui";

/** Admits only administrators; the server functions re-check the role on every call. */
export function resolveCoordinationSession(snapshot: NavigationSessionSnapshot) {
  if (snapshot.status === "unavailable") throw new Error("Session could not be verified");
  if (snapshot.status === "anonymous") {
    throw redirect({ href: "/login?returnTo=%2Fcoordinacion-efa" });
  }
  if (!isAdministrator(snapshot.session.roles)) throw redirect({ href: "/panel" });
  return { session: snapshot.session as PrivateSession };
}

export const Route = createFileRoute("/coordinacion-efa")({
  errorComponent: SessionLoadError,
  validateSearch: validateCoordinationSearch,
  beforeLoad: async ({ context }) =>
    resolveCoordinationSession(
      await context.queryClient.fetchQuery(navigationSessionQueryOptions()),
    ),
  loader: async () => ({
    guards: await listEfaGuardOversight(),
    bases: (await listAdminBases()) as AdminBaseView[],
    institutions: (await listAdminInstitutions()) as AdminInstitutionView[],
  }),
  component: EfaCoordinationPage,
});

function EfaCoordinationPage() {
  const { session } = Route.useRouteContext();
  const { guards, bases, institutions } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  return (
    <PrivateAccountShell
      session={session}
      title="Coordinación"
      description="Guardias de todos los usuarios"
      contentWidth="full"
      surface="calm"
      compactLayout
    >
      <CoordinationAdminLayout active="efa">
        <EfaCoordinationPanel
          guards={guards as EfaOversightGuardView[]}
          search={search}
          onSearchChange={(next) => void navigate({ search: next, replace: true })}
          onGuardsChanged={() => router.invalidate()}
          catalogs={
            <>
              <AdminInstitutionCatalog initialInstitutions={institutions} />
              <AdminBaseCatalog initialBases={bases} />
              <AdminStaffingPlan bases={bases} />
            </>
          }
        />
      </CoordinationAdminLayout>
    </PrivateAccountShell>
  );
}
