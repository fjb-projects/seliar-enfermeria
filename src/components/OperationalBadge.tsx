import { CircleCheck, CircleMinus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { operationalCondition } from "@/lib/agent-condition";

export function OperationalBadge({ status }: { status?: string | null | undefined }) {
  const condition = operationalCondition(status);
  if (!condition) return null;
  const operative = condition === "operative";
  const Icon = operative ? CircleCheck : CircleMinus;
  return (
    <Badge
      variant={operative ? "default" : "outline"}
      className={operative ? "gap-1" : "gap-1 text-muted-foreground"}
    >
      <Icon aria-hidden="true" className="size-3" />
      {operative ? "Operativo" : "No operativo"}
    </Badge>
  );
}
