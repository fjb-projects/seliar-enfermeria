import { GraduationCap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { hasNursingDegree } from "@/lib/agent-registration";

export function DegreeBadge({ registrationNumber }: { registrationNumber?: string | null | undefined }) {
  if (!hasNursingDegree(registrationNumber)) return null;
  return (
    <Badge variant="secondary" className="gap-1" title="Licenciatura en Enfermería">
      <GraduationCap aria-hidden="true" className="size-3" />
      <span aria-hidden="true">Lic.</span>
      <span className="sr-only">Licenciatura en Enfermería</span>
    </Badge>
  );
}
