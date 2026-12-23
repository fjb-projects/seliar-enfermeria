import { createFileRoute } from "@tanstack/react-router";
import { ShiftChangeWorkspace } from "@/components/ShiftChangeWorkspace";

export const Route = createFileRoute("/coordinacion/cambios-guardia")({
  component: ShiftChangeWorkspace,
});
