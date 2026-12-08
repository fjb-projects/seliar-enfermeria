import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { AccountAdminForm } from "@/components/AccountAdminForm";
import { AccountAdminList, type AccountView } from "@/components/AccountAdminList";
import { Button } from "@/components/ui/button";
import type { StaffView } from "@/lib/compensatory-bank.functions";
import {
  linkStaffAccount,
  unlinkStaffAccount,
  type StaffAccountLink,
} from "@/lib/staff-account-link.functions";

export function AgentAccessSection({
  staff,
  accounts,
  links,
  actorId,
  onChanged,
}: {
  staff: StaffView;
  accounts: AccountView[];
  /** Null when the links could not be read. */
  links: StaffAccountLink[] | null;
  actorId: string;
  onChanged: () => Promise<boolean>;
}) {
  const linkFn = useServerFn(linkStaffAccount);
  const unlinkFn = useServerFn(unlinkStaffAccount);
  const [choice, setChoice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const linkedId = links?.find((link) => link.staffId === staff.id)?.userId;
  const linked = accounts.find((account) => account.id === linkedId);
  const free = accounts.filter((account) => !links?.some((link) => link.userId === account.id));
  const email = staff.email?.toLowerCase();
  // A suggestion only: the administrator still has to confirm the link.
  const suggested = free.find((account) => account.email.toLowerCase() === email)?.id ?? "";
  const selected = choice ?? suggested;

  async function save(action: () => Promise<unknown>, failure: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      setChoice(null);
      setConfirming(false);
      await onChanged();
    } catch {
      setError(failure);
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="agent-access-title" className="space-y-3">
      <h3 id="agent-access-title" className="sr-only">
        Acceso a la plataforma
      </h3>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {links === null ? (
        <p role="alert" className="text-sm text-muted-foreground">
          El vínculo con cuentas no está disponible en este momento. Vuelve a cargar la página.
        </p>
      ) : linked ? (
        <>
          <AccountAdminList embedded accounts={[linked]} actorId={actorId} onReload={onChanged} />
          {confirming ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm">La cuenta seguirá existiendo, sin agente asociado.</p>
              <Button
                type="button"
                variant="destructive"
                className="min-h-11"
                disabled={busy}
                onClick={() =>
                  void save(
                    () => unlinkFn({ data: { staffId: staff.id, userId: linked.id } }),
                    "No se pudo desvincular la cuenta. Vuelve a cargar la página.",
                  )
                }
              >
                Confirmar desvinculación
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                Cancelar
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="bg-background min-h-11"
              onClick={() => setConfirming(true)}
            >
              Desvincular cuenta
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">Este agente todavía no tiene acceso.</p>
          {free.length > 0 && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid min-w-0 gap-1 text-sm font-medium">
                Vincular una cuenta existente
                <select
                  className="min-h-11 max-w-full rounded-md border border-input bg-background px-3 font-normal"
                  value={selected}
                  disabled={busy}
                  onChange={(event) => setChoice(event.currentTarget.value)}
                >
                  <option value="">Elegir una cuenta</option>
                  {free.map((account) => (
                    <option key={account.id} value={account.id}>
                      {`${account.name} · ${account.email}${account.id === suggested ? " (mismo correo)" : ""}`}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                type="button"
                className="min-h-11"
                disabled={busy || !selected}
                onClick={() =>
                  void save(
                    () => linkFn({ data: { staffId: staff.id, userId: selected } }),
                    "No se pudo vincular la cuenta. Vuelve a cargar la página.",
                  )
                }
              >
                Vincular cuenta
              </Button>
            </div>
          )}
          <details open={free.length === 0} className="border-t">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
              Crear una cuenta nueva
            </summary>
            <AccountAdminForm
              // Remounts when the stored email changes, so the field never goes stale.
              key={staff.email ?? ""}
              initialName={staff.name.slice(0, 120)}
              initialEmail={staff.email ?? ""}
              emailHint={
                staff.email
                  ? "Es el correo cargado en la ficha."
                  : "El agente no tiene correo cargado."
              }
              onCreated={async (userId) => {
                await save(
                  () => linkFn({ data: { staffId: staff.id, userId } }),
                  "La cuenta se creó, pero no se pudo vincular. Vuelve a cargar la página y vincúlala desde la lista.",
                );
              }}
            />
          </details>
        </>
      )}
    </section>
  );
}
