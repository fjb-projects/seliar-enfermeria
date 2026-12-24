import type { WorkflowContentWidth } from "@/components/WorkflowShell";
import { useEffect, useRef } from "react";
import type { HTMLAttributes, ReactNode } from "react";

const contentWidths: Record<WorkflowContentWidth, string> = {
  narrow: "max-w-2xl",
  wide: "max-w-5xl",
  full: "max-w-[1600px]",
};

type WorkflowHeaderProps = {
  contentWidth?: WorkflowContentWidth;
  /** Shown under the title on desktop only; phones keep just the title. */
  description: string;
  eyebrow: string;
  title: string;
  accountSlot?: ReactNode;
  /** Optional control at the far end of the title row (for example an on-demand info popover). */
  titleAction?: ReactNode | undefined;
  accountDetails?: ReactNode;
  accountInteractionHandlers?: Pick<
    HTMLAttributes<HTMLElement>,
    "onPointerEnter" | "onPointerLeave" | "onFocusCapture" | "onBlurCapture"
  >;
  compactLogo?: boolean;
  hideDesktopTitle?: boolean;
};

export function WorkflowHeader({
  contentWidth = "wide",
  description,
  eyebrow,
  title,
  accountSlot,
  titleAction,
  accountDetails,
  accountInteractionHandlers,
  compactLogo = false,
  hideDesktopTitle = false,
}: WorkflowHeaderProps) {
  const mobileHeaderRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const header = mobileHeaderRef.current;
    if (!header) return;

    const root = document.documentElement;
    const previousHeight = root.style.getPropertyValue("--workflow-header-height");
    const previousPriority = root.style.getPropertyPriority("--workflow-header-height");
    const updateHeight = () => {
      root.style.setProperty(
        "--workflow-header-height",
        `${header.getBoundingClientRect().height}px`,
      );
    };

    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(header);

    return () => {
      observer.disconnect();
      if (previousHeight) {
        root.style.setProperty("--workflow-header-height", previousHeight, previousPriority);
      } else {
        root.style.removeProperty("--workflow-header-height");
      }
    };
  }, []);

  const desktopTitle = (
    <>
      {eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {eyebrow}
        </p>
      )}
      <h1 className="font-display text-xl font-semibold leading-tight text-foreground">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </>
  );

  return (
    <>
      <header
        ref={mobileHeaderRef}
        {...accountInteractionHandlers}
        className="sticky top-0 z-40 border-b-4 border-[var(--brand-orange)] bg-primary text-primary-foreground shadow-md md:hidden"
      >
        <div
          className={`mx-auto w-full ${contentWidths[contentWidth]} ${compactLogo ? "px-3 py-1.5 sm:px-6 sm:py-3" : "px-4 py-1.5 sm:px-6 sm:py-3"}`}
        >
          <div
            className={`flex min-w-0 items-center ${compactLogo ? "gap-2 sm:gap-2.5" : "gap-2.5"}`}
          >
            <img
              src="/logoSIES.jpg"
              alt="Logo SIES"
              className={`shrink-0 rounded-lg ${compactLogo ? "size-10" : "size-11"}`}
            />
            <h1
              className={`min-w-0 font-display font-bold text-primary-foreground ${accountSlot ? "text-lg leading-5" : "text-[1.4rem] leading-6"}`}
            >
              {title}
            </h1>
            {titleAction ? (
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {titleAction}
                {accountSlot}
              </div>
            ) : (
              accountSlot && <div className="ml-auto shrink-0">{accountSlot}</div>
            )}
          </div>
        </div>
        {accountDetails}
      </header>
      {!hideDesktopTitle && (
        <div
          className={`mx-auto hidden w-full ${contentWidths[contentWidth]} px-4 pt-4 sm:px-6 md:block`}
        >
          {titleAction ? (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">{desktopTitle}</div>
              {titleAction}
            </div>
          ) : (
            desktopTitle
          )}
        </div>
      )}
    </>
  );
}
