import type { ReactNode } from "react";

/** Light surface under the home actions; it reaches the bottom of the page behind the mobile bar. */
export function HomeSheet({ children }: { children: ReactNode }) {
  return (
    <div className="-mb-24 flex-1 rounded-t-3xl bg-card px-4 pb-32 pt-5 text-card-foreground md:mb-0 md:px-8 md:pb-14 md:pt-8">
      <div className="mx-auto w-full max-w-6xl">{children}</div>
    </div>
  );
}
