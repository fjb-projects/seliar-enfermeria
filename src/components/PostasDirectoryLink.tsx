import { Link } from "@tanstack/react-router";
import { ChevronRight, MapPin } from "lucide-react";

export function PostasDirectoryLink() {
  return (
    <Link
      to="/postas"
      className="flex min-h-16 items-center gap-3 rounded-xl border border-primary/30 bg-card px-3 py-3 text-card-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
        <MapPin className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-bold leading-tight">Postas sanitarias</span>
        <span className="mt-0.5 block text-sm leading-5 text-muted-foreground">
          Ubicaciones y cómo llegar.
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
