import { createFileRoute } from "@tanstack/react-router";

// import { CompensatoryGoogleForm } from "@/components/CompensatoryGoogleForm";
import { CompensatoryPolicyInfo } from "@/components/CompensatoryPolicyInfo";
import { CompensatoryPublicForm } from "@/components/CompensatoryPublicForm";
import { WorkflowHeader } from "@/components/WorkflowHeader";
import { WorkflowIntro } from "@/components/WorkflowIntro";
import { WorkflowShell } from "@/components/WorkflowShell";

export const Route = createFileRoute("/compensatorio")({
  head: () => ({
    meta: [
      { title: "Compensatorio | SeLIAR" },
      {
        name: "description",
        content: "Solicitud de horas compensatorias para el equipo de enfermería.",
      },
    ],
  }),
  component: Compensatorio,
});

// Live public flow: requests are stored in the database and resolved by Coordinación.
// The Google Forms flow is paused. To roll back, restore the commented import and
// return the commented component instead:
// return <CompensatoryGoogleForm />;
export function Compensatorio() {
  return (
    <WorkflowShell
      contentWidth="narrow"
      header={
        <WorkflowHeader
          eyebrow="Gestiones de enfermería"
          title="Solicitud de compensatorio"
          description="Registrá horas compensatorias para su evaluación."
          contentWidth="narrow"
        />
      }
    >
      <WorkflowIntro
        eyebrow="Solicitud de compensatorio"
        description="Consultá la normativa y completá una solicitud para su revisión."
      >
        <span className="mb-4 inline-flex w-fit items-center rounded-full bg-warning-soft px-3 py-1.5 text-xs font-bold text-warning-foreground">
          Solicitud pendiente de evaluación
        </span>
      </WorkflowIntro>

      <CompensatoryPolicyInfo />
      <CompensatoryPublicForm />
    </WorkflowShell>
  );
}
