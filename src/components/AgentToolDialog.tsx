import { Pencil, UserPlus } from "lucide-react";
import { useCallback, useState } from "react";
import { CompensatoryBankPanel } from "@/components/CompensatoryBankPanel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { StaffView } from "@/lib/compensatory-bank.functions";

const copy = {
  create: {
    trigger: "Agregar agente",
    title: "Nuevo agente",
    description: "Se suma al listado de agentes. No crea una cuenta de acceso.",
    Icon: UserPlus,
  },
  profile: {
    trigger: "Editar datos",
    title: "Editar datos del agente",
    description:
      "Cada cambio queda registrado con su motivo. Para eliminar un agente con cuenta, primero desvincúlala.",
    Icon: Pencil,
  },
};

export function AgentToolDialog({
  tool,
  agents,
  agentId,
  onSaved,
}: {
  tool: "create" | "profile";
  agents: StaffView[];
  agentId?: string;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { trigger, title, description, Icon } = copy[tool];
  // Stable identity: the panel reports success from an effect that depends on this callback.
  const finish = useCallback(() => {
    setOpen(false);
    setBusy(false);
    onSaved();
  }, [onSaved]);

  return (
    <Dialog open={open} onOpenChange={(next) => (next || !busy) && setOpen(next)}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={tool === "create" ? "default" : "outline"}
          className="min-h-11"
        >
          <Icon aria-hidden="true" />
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <CompensatoryBankPanel
          initialStaff={agents}
          {...(agentId ? { initialSelectedId: agentId } : {})}
          tool={tool}
          onSaved={finish}
          onExit={() => setOpen(false)}
          onBusyChange={setBusy}
        />
      </DialogContent>
    </Dialog>
  );
}
