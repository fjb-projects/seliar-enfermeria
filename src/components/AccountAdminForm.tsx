import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createAccount } from "@/lib/accounts.functions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AccountAdminForm({
  onCreated,
  initialName = "",
  initialEmail = "",
  emailHint,
}: {
  onCreated: (userId: string) => Promise<void>;
  initialName?: string;
  initialEmail?: string;
  emailHint?: string;
}) {
  const createFn = useServerFn(createAccount);
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [efa, setEfa] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const created = await createFn({
        data: {
          name,
          email,
          password,
          roles: [...(efa ? ["efa" as const] : []), ...(admin ? ["admin" as const] : [])],
        },
      });
      setName("");
      setEmail("");
      setPassword("");
      setEfa(false);
      setAdmin(false);
      await onCreated(created.id);
      setMessage("La cuenta se creó correctamente.");
    } catch {
      setError("No se pudo crear la cuenta. Revisa los datos o actualiza la lista.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid items-start gap-4 @2xl/main:grid-cols-3" onSubmit={submit}>
      <div className="space-y-1">
        <Label htmlFor="account-name">Nombre</Label>
        <Input
          id="account-name"
          autoComplete="off"
          required
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="account-email">Correo</Label>
        <Input
          id="account-email"
          type="email"
          autoComplete="off"
          aria-describedby={emailHint ? "account-email-hint" : undefined}
          required
          maxLength={255}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        {emailHint && (
          <p id="account-email-hint" className="text-xs text-muted-foreground">
            {emailHint}
          </p>
        )}
      </div>
      <div className="space-y-1">
        <Label htmlFor="account-password">Contraseña inicial</Label>
        <Input
          id="account-password"
          type="password"
          autoComplete="new-password"
          aria-describedby="account-password-hint"
          required
          minLength={12}
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <p id="account-password-hint" className="text-xs text-muted-foreground">
          Mínimo 12 caracteres.
        </p>
      </div>
      <fieldset className="col-span-full flex flex-wrap gap-x-6">
        <legend className="text-sm font-medium">Permisos</legend>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Checkbox checked={efa} onCheckedChange={(checked) => setEfa(checked === true)} />
          Acceso EFA
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Checkbox checked={admin} onCheckedChange={(checked) => setAdmin(checked === true)} />
          Administración (incluye EFA)
        </label>
      </fieldset>
      {error && (
        <p role="alert" className="col-span-full text-sm text-destructive">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="col-span-full text-sm text-green-700">
          {message}
        </p>
      )}
      <Button
        type="submit"
        disabled={busy}
        className="col-span-full min-h-11 w-full justify-self-start sm:w-auto"
      >
        {busy ? "Creando…" : "Crear cuenta"}
      </Button>
    </form>
  );
}
