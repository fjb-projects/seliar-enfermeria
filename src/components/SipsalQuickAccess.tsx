import { Link } from "@tanstack/react-router";
import { BookOpen, ChevronDown, ChevronRight, Stethoscope } from "lucide-react";
import { SipsalContactLinks } from "@/components/SipsalContactLinks";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

type SipsalQuickAccessProps = {
  /** "home" is the row in the public Gestiones list; "menu" is the bottom navigation menu. */
  variant: "home" | "menu";
  defaultOpen?: boolean;
  onNavigate?: () => void;
};

/** Collapsed SIPSAL row that opens to the guide link and the two contact channels. */
export function SipsalQuickAccess({
  variant,
  defaultOpen = false,
  onNavigate,
}: SipsalQuickAccessProps) {
  const home = variant === "home";

  return (
    <Collapsible
      defaultOpen={defaultOpen}
      className="group/sipsal rounded-xl bg-[var(--brand-orange)] text-primary shadow-sm"
    >
      <CollapsibleTrigger
        className={`flex w-full items-center gap-3 rounded-xl text-left text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.65),0_1px_2px_rgb(0_0_0/0.65)] [&>svg]:[filter:drop-shadow(0_1px_2px_rgb(0_0_0/0.65))_drop-shadow(0_1px_2px_rgb(0_0_0/0.65))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset ${home ? "min-h-16 px-3 py-3" : "min-h-12 px-3 py-2"}`}
      >
        <span
          className={`flex shrink-0 items-center justify-center rounded-xl bg-white/90 text-primary ${home ? "size-10" : "size-8"}`}
        >
          <Stethoscope className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`block font-display font-bold leading-tight ${home ? "text-lg" : "text-sm"}`}
          >
            SIPSAL
          </span>
          <span className={`block leading-5 ${home ? "text-sm" : "text-xs"}`}>
            Enfermedad y accidente laboral
          </span>
        </span>
        <ChevronDown
          className="size-5 shrink-0 transition-transform group-data-[state=open]/sipsal:rotate-180 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-2 px-3 pb-3">
        <Link
          to="/sipsal"
          onClick={onNavigate}
          className="flex min-h-12 items-center gap-3 rounded-lg border border-white/70 px-3 py-2 text-sm font-bold text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.65),0_1px_2px_rgb(0_0_0/0.65)] [&>svg]:[filter:drop-shadow(0_1px_2px_rgb(0_0_0/0.65))_drop-shadow(0_1px_2px_rgb(0_0_0/0.65))] transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset motion-reduce:transition-none"
        >
          <BookOpen className="size-5 shrink-0" aria-hidden="true" />
          <span className="flex-1">Cómo se tramita</span>
          <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
        </Link>
        <SipsalContactLinks compact={!home} />
      </CollapsibleContent>
    </Collapsible>
  );
}
