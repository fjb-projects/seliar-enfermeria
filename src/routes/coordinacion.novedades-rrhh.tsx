import { createFileRoute, useRouter } from "@tanstack/react-router";
import { z } from "zod";
import { HrNoveltiesAdmin } from "@/components/HrNoveltiesAdmin";
import { listCompensatoryStaff } from "@/lib/compensatory-bank.functions";
import { getHrWorkspace } from "@/lib/hr-novelties.functions";

const PAGE = 30;

export const Route = createFileRoute("/coordinacion/novedades-rrhh")({
  validateSearch: z.object({
    partes: z.number().int().min(PAGE).max(1000).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ reportLimit: search.partes ?? PAGE }),
  loader: async ({ deps }) => {
    const [workspace, staff] = await Promise.all([
      getHrWorkspace({ data: deps }),
      listCompensatoryStaff(),
    ]);
    return {
      workspace,
      agents: staff
        .filter(({ isActive }) => isActive)
        .map(({ id, name, dni }) => ({ id, name, dni })),
    };
  },
  component: HrNoveltiesPage,
});

function HrNoveltiesPage() {
  const { workspace, agents } = Route.useLoaderData();
  const { reportLimit } = Route.useLoaderDeps();
  const router = useRouter();
  const navigate = Route.useNavigate();
  return (
    <HrNoveltiesAdmin
      workspace={workspace}
      agents={agents}
      onChanged={() => router.invalidate({ sync: true })}
      onMoreReports={() =>
        void navigate({ search: { partes: reportLimit + PAGE }, resetScroll: false })
      }
    />
  );
}
