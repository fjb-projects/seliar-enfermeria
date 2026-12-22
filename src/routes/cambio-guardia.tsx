import { createFileRoute } from "@tanstack/react-router";

// import { ShiftChangeGoogleForm } from "@/components/ShiftChangeGoogleForm";
import { ShiftChangePublicForm } from "@/components/ShiftChangePublicForm";
import { WorkflowHeader } from "@/components/WorkflowHeader";
import { WorkflowIntro } from "@/components/WorkflowIntro";
import { WorkflowShell } from "@/components/WorkflowShell";

export const Route = createFileRoute("/cambio-guardia")({
  head: () => ({
    meta: [
      { title: "Cambio de guardia | SeLIAR" },
      {
        name: "description",
        content: "Solicitud de cambio de guardia de común acuerdo, pendiente de aprobación.",
      },
    ],
  }),
  component: CambioGuardia,
});

// Live public flow: requests are stored in the database and resolved by Coordinación.
// The Google Forms flow is paused. To roll back, restore the commented import and
// return the commented component instead:
// return <ShiftChangeGoogleForm />;
export function CambioGuardia() {
  return (
    <WorkflowShell
      contentWidth="narrow"
      header={
        <WorkflowHeader
          eyebrow="Gestiones de enfermería"
          title="Cambio de guardia"
          description="Formulario de solicitud entre colegas"
          contentWidth="narrow"
        />
      }
    >
      <WorkflowIntro
        eyebrow="Solicitud de cambio"
        description="Solicitá un cambio de común acuerdo. La solicitud queda pendiente de aprobación."
      >
        <span className="mb-4 inline-flex w-fit items-center rounded-full bg-warning-soft px-3 py-1.5 text-xs font-bold text-warning-foreground">
          Pendiente de aprobación
        </span>
      </WorkflowIntro>
      <ShiftChangePublicForm />
    </WorkflowShell>
  );
}
