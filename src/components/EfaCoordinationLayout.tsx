import { useState, type CSSProperties, type ReactNode } from "react";
import { BookOpen, ClipboardList, Menu, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  EfaCoordinationFilterFields,
  type CoordinationOwnerOption,
} from "@/components/EfaCoordinationFilters";
import { cn } from "@/lib/utils";
import {
  clearCoordinationFilters,
  countActiveFilters,
  type CoordinationSearch,
} from "@/lib/efa-coordination-filters";

export type CoordinationSectionId = "guards" | "catalogs";
type CoordinationSection = { id: CoordinationSectionId; label: string; icon: LucideIcon };

/** Sections of the area. Statistics joins this list once it exists. */
const coordinationSections: readonly CoordinationSection[] = [
  { id: "guards", label: "Guardias", icon: ClipboardList },
  { id: "catalogs", label: "Catálogos", icon: BookOpen },
];

type FilterProps = {
  owners: readonly CoordinationOwnerOption[];
  search: CoordinationSearch;
  onSearchChange: (next: CoordinationSearch) => void;
};

// The sidebar carries the workflow gradient, where no single text color reaches 4.5:1 across
// orange, pink and violet. Labels, nav items and counts sitting directly on it use white with a
// dense dark shadow (icons get the same as a drop-shadow); form controls sit on an opaque card.
const onGradientText = "font-semibold text-white [text-shadow:0_2px_2px_rgb(0_0_0/0.75)]";
const onGradientIcon = "[&_svg]:drop-shadow-[0_2px_2px_rgb(0_0_0/0.75)]";
// Hover and the active item switch to the light sidebar-accent pill, so the shadow steps aside.
const onGradientMenuButton = cn(
  onGradientText,
  onGradientIcon,
  "hover:[text-shadow:none] hover:[&_svg]:drop-shadow-none",
  "data-[active=true]:font-semibold data-[active=true]:[text-shadow:none] data-[active=true]:[&_svg]:drop-shadow-none",
);

function filterCountLabel(count: number) {
  return count ? `Filtros (${count})` : "Filtros";
}

type SectionProps = {
  active: CoordinationSectionId;
  onSectionChange: (next: CoordinationSectionId) => void;
};

function SectionMenu({ active, onSectionChange }: SectionProps) {
  return (
    <SidebarMenu>
      {coordinationSections.map((section) => (
        <SidebarMenuItem key={section.id}>
          <SidebarMenuButton
            isActive={section.id === active}
            aria-current={section.id === active ? "page" : undefined}
            tooltip={section.label}
            className={onGradientMenuButton}
            onClick={() => onSectionChange(section.id)}
          >
            <section.icon aria-hidden="true" />
            <span>{section.label}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

function DesktopSidebar({
  active,
  onSectionChange,
  owners,
  search,
  onSearchChange,
}: FilterProps & SectionProps) {
  const { isMobile, setOpen } = useSidebar();
  const activeCount = countActiveFilters(search);
  // On phones the sections live in their own sheet and the filters in a drawer.
  if (isMobile) return null;
  return (
    <Sidebar
      collapsible="icon"
      aria-label="Coordinación EFA"
      // A full-height left column in the page flow: it sits under the top nav and stays pinned
      // once that nav scrolls away, instead of the fixed viewport rail shadcn renders by default.
      // The gradient goes on the inner panel (which fills the collapsing rail), over a white base.
      className="sticky top-0 h-svh [&>[data-sidebar=sidebar]]:bg-white [&>[data-sidebar=sidebar]]:bg-[image:var(--workflow-background)]"
    >
      <SidebarHeader className="flex-row items-center justify-between">
        <span
          className={cn(
            "px-2 text-xs uppercase tracking-wide group-data-[collapsible=icon]:hidden",
            onGradientText,
          )}
        >
          Secciones
        </span>
        <SidebarTrigger
          aria-label="Contraer o expandir el panel lateral"
          className={cn("text-white", onGradientIcon, "hover:[&_svg]:drop-shadow-none")}
        />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="pt-0">
          <SidebarGroupContent>
            <SectionMenu active={active} onSectionChange={onSectionChange} />
          </SidebarGroupContent>
        </SidebarGroup>
        {active === "guards" && (
          <>
            <SidebarSeparator className="bg-white/60" />
            <SidebarGroup>
              <SidebarGroupLabel
                className={cn("justify-between text-xs uppercase tracking-wide", onGradientText)}
              >
                <span>Filtros</span>
                {activeCount > 0 && (
                  <span className="font-medium normal-case tabular-nums">
                    {activeCount} activos
                  </span>
                )}
              </SidebarGroupLabel>
              <SidebarGroupContent className="group-data-[collapsible=icon]:hidden">
                <div className="mt-1 space-y-4 rounded-lg bg-card p-2 text-card-foreground shadow-sm">
                  <EfaCoordinationFilterFields
                    idPrefix="sidebar-filter"
                    owners={owners}
                    value={search}
                    onChange={onSearchChange}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full justify-center"
                    disabled={activeCount === 0}
                    onClick={() => onSearchChange(clearCoordinationFilters(search))}
                  >
                    {activeCount ? `Limpiar filtros (${activeCount})` : "Limpiar filtros"}
                  </Button>
                </div>
              </SidebarGroupContent>
              <SidebarMenu className="hidden group-data-[collapsible=icon]:flex">
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip={filterCountLabel(activeCount)}
                    aria-label={`Mostrar ${filterCountLabel(activeCount).toLowerCase()}`}
                    className={onGradientMenuButton}
                    onClick={() => setOpen(true)}
                  >
                    <SlidersHorizontal aria-hidden="true" />
                  </SidebarMenuButton>
                  {activeCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-0.5 -top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] ring-2 ring-white font-semibold tabular-nums text-primary-foreground"
                    >
                      {activeCount}
                    </span>
                  )}
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>
          </>
        )}
      </SidebarContent>
    </Sidebar>
  );
}

function MobileSections({ active, onSectionChange }: SectionProps) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 md:hidden"
          aria-label="Secciones de Coordinación EFA"
        >
          <Menu aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 p-4">
        <SheetHeader className="text-left">
          <SheetTitle>Coordinación EFA</SheetTitle>
          <SheetDescription>Elegí una sección.</SheetDescription>
        </SheetHeader>
        <nav aria-label="Secciones" className="mt-4">
          <ul className="space-y-1">
            {coordinationSections.map((section) => (
              <li key={section.id}>
                <button
                  type="button"
                  aria-current={section.id === active ? "page" : undefined}
                  className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm font-medium aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground"
                  onClick={() => {
                    onSectionChange(section.id);
                    setOpen(false);
                  }}
                >
                  <section.icon className="size-4" aria-hidden="true" />
                  {section.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </SheetContent>
    </Sheet>
  );
}

function MobileFilters({ owners, search, onSearchChange }: FilterProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(search);
  const activeCount = countActiveFilters(search);
  return (
    <Drawer
      open={open}
      shouldScaleBackground={false}
      onOpenChange={(next) => {
        if (next) setDraft(search);
        setOpen(next);
      }}
    >
      <DrawerTrigger asChild>
        <Button type="button" variant="outline" className="min-h-11 shrink-0 gap-2 md:hidden">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          {filterCountLabel(activeCount)}
        </Button>
      </DrawerTrigger>
      <DrawerContent className="max-h-[90svh]">
        <DrawerHeader className="text-left">
          <DrawerTitle>Filtros de guardias</DrawerTitle>
          <DrawerDescription>Los cambios se aplican al tocar Aplicar.</DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-4">
          <EfaCoordinationFilterFields
            idPrefix="drawer-filter"
            owners={owners}
            value={draft}
            onChange={setDraft}
            touch
          />
        </div>
        <DrawerFooter className="grid grid-cols-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => setDraft(clearCoordinationFilters(draft))}
          >
            Limpiar
          </Button>
          <Button
            type="button"
            className="min-h-11"
            onClick={() => {
              onSearchChange(draft);
              setOpen(false);
            }}
          >
            Aplicar
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

/**
 * The "Coordinación EFA" area: a collapsible sidebar with the sections and the current
 * section's filters on desktop, and a sections sheet plus a filters drawer on phones.
 */
export function EfaCoordinationLayout({
  active,
  onSectionChange,
  owners,
  search,
  onSearchChange,
  meta,
  children,
}: FilterProps &
  SectionProps & {
    /** Short context next to the section title, such as the visible guard count. */
    meta?: ReactNode;
    children: ReactNode;
  }) {
  const section = coordinationSections.find((item) => item.id === active)!;
  return (
    <SidebarProvider
      className="min-h-0 gap-6"
      style={{ "--sidebar-width": "15rem" } as CSSProperties}
    >
      <DesktopSidebar
        active={active}
        onSectionChange={onSectionChange}
        owners={owners}
        search={search}
        onSearchChange={onSearchChange}
      />
      {/* Named container: the guard list picks table or cards from the room left by the sidebar. */}
      <div className="@container/main min-w-0 flex-1 space-y-4">
        <header className="flex min-h-11 items-center gap-2">
          <MobileSections active={active} onSectionChange={onSectionChange} />
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
            <h2 className="text-xl font-semibold">{section.label}</h2>
            {meta && <p className="text-sm text-muted-foreground">{meta}</p>}
          </div>
          {active === "guards" && (
            <MobileFilters owners={owners} search={search} onSearchChange={onSearchChange} />
          )}
        </header>
        {children}
      </div>
    </SidebarProvider>
  );
}
