import { CheckCircle2, MailWarning } from "lucide-react";
import { useState, type ReactNode } from "react";

import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  MOBILE_CHOICES,
  normalizeAgentSearch,
  RESOLUTION_EMAIL_SENDER,
  resolveUniquePublicAgentId,
  uniqueAgent,
  type PublicAgentOption,
} from "@/lib/public-agents";

const labelClass = "block text-xs font-bold uppercase tracking-[0.06em] text-foreground";

/** Searchable official-name list. It never receives nor shows contact data. */
export function PublicAgentPicker({
  id,
  label,
  agents,
  loading,
  loadError,
  onRetry,
  selectedId,
  excludedId,
  onSelect,
  error,
  help,
}: {
  id: string;
  label: string;
  agents: PublicAgentOption[] | null;
  loading: boolean;
  loadError: string | null;
  onRetry: () => void;
  selectedId: string;
  excludedId?: string;
  onSelect: (id: string) => void;
  error?: string;
  help?: string;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const selected = agents ? uniqueAgent(agents, selectedId) : undefined;
  const matches = (agents ?? [])
    .filter(
      (agent) =>
        agent.id !== excludedId &&
        normalizeAgentSearch(agent.name).includes(normalizeAgentSearch(search)),
    )
    .slice(0, 60);
  return (
    <div
      className="space-y-1.5"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={`${id}-search`} className={labelClass}>
        {label} <span aria-hidden="true">*</span>
      </label>
      <input
        id={`${id}-search`}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={`${id}-options`}
        autoComplete="off"
        placeholder="Buscá por nombre y apellido"
        value={selected && !search ? selected.name : search}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setSearch(event.currentTarget.value);
          setOpen(true);
          onSelect("");
        }}
        className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/35"
      />
      {loading && (
        <p className="text-xs text-muted-foreground" role="status">
          Cargando agentes…
        </p>
      )}
      {loadError && (
        <div
          className="flex items-center justify-between gap-3 text-xs text-destructive"
          role="alert"
        >
          <span>{loadError}</span>
          <button type="button" className="font-bold underline" onClick={onRetry}>
            Reintentar
          </button>
        </div>
      )}
      {agents && open && (
        <ul
          id={`${id}-options`}
          role="listbox"
          // Keeps focus in the input: clicking an option or the scrollbar must not close the list.
          onMouseDown={(event) => event.preventDefault()}
          aria-label={label}
          className="max-h-40 overflow-y-auto rounded-md border border-border bg-background p-1"
        >
          {matches.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted-foreground" role="status">
              No se encontraron agentes.
            </li>
          ) : (
            matches.map((agent) => {
              const isUnique = resolveUniquePublicAgentId(agents, agent.name) === agent.id;
              return (
                <li key={agent.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedId === agent.id}
                    disabled={!isUnique}
                    onClick={() => {
                      onSelect(agent.id);
                      setSearch("");
                      setOpen(false);
                    }}
                    className="flex min-h-10 w-full items-center justify-between gap-2 rounded px-3 py-2 text-left text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span>{agent.name}</span>
                    {!isUnique && (
                      <span className="text-xs text-muted-foreground">Nombre repetido</span>
                    )}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
      {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
      {help && <p className="text-xs leading-5 text-muted-foreground">{help}</p>}
    </div>
  );
}

export function PublicMobileSelect({
  id,
  label,
  value,
  onChange,
  showError,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  showError: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={labelClass}>
        {label} <span aria-hidden="true">*</span>
      </label>
      <select
        id={id}
        required
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
      >
        <option value="">Seleccioná un móvil</option>
        {MOBILE_CHOICES.map((mobile) => (
          <option key={mobile} value={mobile}>
            {mobile}
          </option>
        ))}
      </select>
      {showError && !value && (
        <p className="text-xs font-semibold text-destructive">Seleccioná un móvil.</p>
      )}
    </div>
  );
}

export function PublicEmailField({
  hasProfileEmail,
  value,
  onChange,
}: {
  hasProfileEmail: boolean;
  value: string;
  onChange: (value: string) => void;
}) {
  if (hasProfileEmail) {
    return (
      <div className="space-y-1.5">
        <p className="text-xs font-bold uppercase tracking-[0.06em] text-foreground">
          Correo electrónico
        </p>
        <p className="text-sm text-foreground">
          Ya hay un correo registrado para recibir la respuesta.
        </p>
        <p className="text-sm text-muted-foreground">
          Si necesitás cambiarlo, contactá a Coordinación.
        </p>
      </div>
    );
  }
  return (
    <PublicField
      id="public-requester-email"
      label="Correo electrónico"
      type="email"
      value={value}
      onChange={onChange}
      help="Coordinación usará este correo para enviarte la respuesta cuando resuelva la solicitud."
    />
  );
}

export function PublicField({
  id,
  label,
  value,
  onChange,
  type = "text",
  inputMode,
  min,
  help,
  required = true,
  disabled = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "date" | "email" | "text" | "time";
  inputMode?: "decimal";
  min?: string;
  help?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-bold uppercase tracking-[0.06em] text-foreground"
      >
        {label} {required && <span aria-hidden="true">*</span>}
      </label>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        min={min}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        required={required}
        disabled={disabled}
        autoComplete={type === "email" ? "email" : undefined}
        maxLength={type === "text" || type === "email" ? 255 : undefined}
        className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-inner outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/35 motion-reduce:transition-none"
      />
      {help && <p className="text-xs leading-5 text-muted-foreground">{help}</p>}
    </div>
  );
}

/** Copy of the final screen, kept free of dialog context so it can be rendered on its own. */
export function ResolutionEmailNotice({ children }: { children?: ReactNode }) {
  const [mailbox, domain] = RESOLUTION_EMAIL_SENDER.address.split("@");
  return (
    <div className="mt-4 flex gap-3 rounded-lg border border-warning/35 bg-warning-soft px-3 py-3 text-left text-sm text-warning-foreground">
      <MailWarning className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-1.5">
        <p>
          El correo llegará desde{" "}
          <strong className="break-words">
            {mailbox}@<wbr />
            {domain}
          </strong>{" "}
          ({RESOLUTION_EMAIL_SENDER.name}).
        </p>
        <p>Si no lo ves en tu bandeja de entrada, revisá la carpeta de spam o correo no deseado.</p>
        {children}
      </div>
    </div>
  );
}

export function PublicRequestConfirmation({
  onStartAnother,
  children,
}: {
  onStartAnother: () => void;
  children?: ReactNode;
}) {
  return (
    <section className="py-2 text-center" aria-labelledby="public-confirmation-heading">
      <CheckCircle2 className="mx-auto size-10 text-primary" aria-hidden="true" />
      <DialogHeader className="mt-3 sm:text-center">
        <DialogTitle id="public-confirmation-heading">Solicitud registrada</DialogTitle>
        <DialogDescription>
          Coordinación revisará tu pedido. Recibirás la respuesta por correo a la brevedad.
        </DialogDescription>
      </DialogHeader>
      <ResolutionEmailNotice>{children}</ResolutionEmailNotice>
      <button
        type="button"
        onClick={onStartAnother}
        className="mt-5 min-h-11 rounded-lg border border-input bg-background px-4 text-sm font-bold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Iniciar otra solicitud
      </button>
    </section>
  );
}

export function PublicSummaryRow({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[1.5rem_6rem_1fr] items-center gap-2 py-2.5">
      <span className="size-4 text-muted-foreground">{icon}</span>
      <dt className="text-xs font-bold uppercase text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm font-semibold text-foreground">{value}</dd>
    </div>
  );
}
