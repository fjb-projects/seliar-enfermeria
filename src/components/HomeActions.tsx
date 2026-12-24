import { Link } from "@tanstack/react-router";
import { MapPin, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type HomeAction = {
  to: "/ingreso" | "/control-guardia" | "/guardia-efa" | "/episodios-efa";
  title: string;
  /** Alternates with the title inside the card. */
  hint?: string;
  icon: LucideIcon;
};

const cardClass =
  "mx-auto flex w-full items-center rounded-2xl shadow-[0_8px_20px_oklch(0.2_0.04_202/0.25)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary active:brightness-95 motion-reduce:transition-none";
const titleClass = "font-display text-lg font-bold leading-tight md:text-xl";

function ActionCard({ to, title, hint, icon: Icon }: HomeAction) {
  return (
    <Link
      to={to}
      className={`${cardClass} min-h-17 gap-2.5 bg-primary px-3 py-2.5 text-primary-foreground hover:bg-primary/90 md:gap-4 md:px-5`}
    >
      <Icon className="size-6 shrink-0 text-[var(--brand-orange)]" aria-hidden="true" />
      {hint ? (
        <span className="home-action-text">
          <span className={titleClass}>{title}</span>{" "}
          <span className="text-xs leading-snug md:text-sm">{hint}</span>
        </span>
      ) : (
        <span className={titleClass}>{title}</span>
      )}
    </Link>
  );
}

/** First block of the home: what the person came to do, then the health post directory. */
export function HomeActions({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions: HomeAction[];
  children?: ReactNode;
}) {
  return (
    <section
      aria-labelledby="home-actions-title"
      className="mx-auto w-full max-w-3xl space-y-3 px-4 pb-5 pt-4 md:pb-8 md:pt-7"
    >
      <div className="text-center">
        <h2
          id="home-actions-title"
          className="text-balance font-display text-3xl font-bold leading-tight"
        >
          {title}
        </h2>
        {description && <p className="mt-0.5 text-sm font-semibold">{description}</p>}
      </div>
      <div className={`grid gap-3 md:gap-4 ${actions.length > 1 ? "grid-cols-2" : ""}`}>
        {actions.map((action) => (
          <ActionCard key={action.to} {...action} />
        ))}
      </div>
      <Link
        to="/postas"
        className={`${cardClass} min-h-12 justify-center gap-2.5 bg-card px-3 py-2 text-card-foreground hover:bg-secondary`}
      >
        <MapPin className="size-6 shrink-0 text-warning" aria-hidden="true" />
        <span className={titleClass}>Postas sanitarias</span>
      </Link>
      {children}
    </section>
  );
}
