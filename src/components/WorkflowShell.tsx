import type { ReactNode } from "react";

/** "full" spans the page (with a generous cap) for dense, desktop-heavy areas. */
export type WorkflowContentWidth = "narrow" | "wide" | "full";

const contentWidths: Record<WorkflowContentWidth, string> = {
  narrow: "max-w-2xl",
  wide: "max-w-5xl",
  full: "max-w-[1600px]",
};

/**
 * "gradient" paints the workflow gradient behind the whole page. "calm" keeps it on phones only:
 * from `md` the page is the plain theme background, with a decorative blurred logo behind the
 * content and the gradient left to the area's own sidebar. "neutral" uses the plain theme
 * background at every breakpoint without decorative artwork.
 */
export type WorkflowSurface = "gradient" | "calm" | "neutral" | "santafe-focus";

const mainMotion =
  "min-h-screen pb-24 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300 motion-reduce:animate-none md:pb-0";

type WorkflowShellProps = {
  children: ReactNode;
  contentWidth?: WorkflowContentWidth;
  header: ReactNode;
  surface?: WorkflowSurface;
  compactLayout?: boolean;
};

/**
 * Decorative backdrop, desktop and light theme only. The sticky layer keeps the logo in view while
 * the page scrolls without a fixed-position filter. `mix-blend-multiply` sits on that layer (not
 * on the image) so its white half multiplies away against the page background; `overflow-clip`
 * (not `hidden`) clips the blur without turning the layer into a scroll container for the sticky.
 */
function CalmBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0  hidden overflow-clip md:block dark:hidden"
      data-calm-backdrop=""
    >
      <div className="sticky top-0 h-svh overflow-clip opacity-15 mix-blend-multiply">
        <img
          src="/logoSIES.jpg"
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="absolute -bottom-6 -right-1 aspect-square z-50 w-[44rem] max-w-none"
        />
      </div>
    </div>
  );
}

export function WorkflowShell({
  children,
  contentWidth = "wide",
  header,
  surface = "gradient",
  compactLayout = false,
}: WorkflowShellProps) {
  const calm = surface === "calm";
  const background =
    surface === "neutral" || surface === "santafe-focus"
      ? `${surface === "neutral" ? "bg-background" : "bg-santafe-focus"} text-foreground [&_button.bg-indigo-400]:bg-background [&_a.bg-indigo-400]:bg-background [&_button.bg-indigo-400]:shadow-none [&_a.bg-indigo-400]:shadow-none`
      : calm
        ? "workflow-background-mobile-only relative"
        : "workflow-background";
  return (
    <main className={`${background} ${mainMotion}${compactLayout ? " md:min-h-0" : ""}`}>
      {calm && <CalmBackdrop />}
      {header}
      <div
        className={`mx-auto w-full ${compactLayout ? "max-w-none px-0 pt-0" : `${contentWidths[contentWidth]} px-4 pt-4 sm:px-6 sm:pt-6`}`}
      >
        {children}
      </div>
    </main>
  );
}
