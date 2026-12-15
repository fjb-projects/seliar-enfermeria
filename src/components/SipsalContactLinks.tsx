import { MessageCircle, Phone } from "lucide-react";
import { SIPSAL_ACCIDENT_LINE, SIPSAL_WHATSAPP } from "@/lib/sipsal-guide";

const channels = [
  {
    key: "whatsapp",
    label: "Enfermedad común",
    detail: `WhatsApp ${SIPSAL_WHATSAPP.display}`,
    href: SIPSAL_WHATSAPP.href,
    icon: MessageCircle,
    external: true,
  },
  {
    key: "accident",
    label: "Accidente laboral",
    detail: `Llamar al ${SIPSAL_ACCIDENT_LINE.display}`,
    href: SIPSAL_ACCIDENT_LINE.href,
    icon: Phone,
    external: false,
  },
] as const;

/** The two SIPSAL channels as one-tap actions: WhatsApp with "Hola" ready, and a phone call. */
export function SipsalContactLinks({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`grid gap-2 ${compact ? "grid-cols-2" : ""}`}>
      {channels.map(({ key, label, detail, href, icon: Icon, external }) => (
        <a
          key={key}
          href={href}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className={`flex min-h-12 items-center gap-3 rounded-lg bg-white text-primary shadow-sm transition-colors hover:bg-white/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:brightness-95 motion-reduce:transition-none ${compact ? "flex-col justify-center gap-1 px-2 py-2 text-center" : "px-3 py-2"}`}
        >
          <Icon className="size-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0">
            <span className={`block font-bold leading-tight ${compact ? "text-xs" : "text-sm"}`}>
              {label}
            </span>
            <span
              className={`block leading-tight text-primary/75 ${compact ? "text-[11px]" : "text-xs"}`}
            >
              {detail}
            </span>
          </span>
        </a>
      ))}
    </div>
  );
}
