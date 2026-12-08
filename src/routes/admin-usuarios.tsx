import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { PrivateAccountShell, type PrivateSession } from "@/components/PrivateAccountShell";
import { CoordinationAdminLayout } from "@/components/CoordinationAdminLayout";
import { readSession } from "@/lib/auth.functions";
import { isAdministrator } from "@/lib/private-ui";

export const Route = createFileRoute("/admin-usuarios")({
  beforeLoad: async () => {
    let session;
    try {
      session = await readSession();
    } catch {
      throw redirect({ href: "/login?returnTo=%2Fadmin-usuarios" });
    }
    if (!session) throw redirect({ href: "/login?returnTo=%2Fadmin-usuarios" });
    if (!isAdministrator(session.roles)) throw redirect({ href: "/panel" });
    return { session: session as PrivateSession };
  },
  component: AdminUsersLayout,
});

function AdminUsersLayout() {
  const { session } = Route.useRouteContext();
  return (
    <PrivateAccountShell
      session={session}
      title="Coordinación"
      description="Usuarios y accesos"
      contentWidth="full"
      surface="calm"
      compactLayout
    >
      <CoordinationAdminLayout active="users">
        <Outlet />
      </CoordinationAdminLayout>
    </PrivateAccountShell>
  );
}
