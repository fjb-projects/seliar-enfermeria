import { useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  EfaCoordinationFilterFields,
  type CoordinationOwnerOption,
} from "@/components/EfaCoordinationFilters";
import {
  clearCoordinationFilters,
  countActiveFilters,
  type CoordinationSearch,
} from "@/lib/efa-coordination-filters";

export type CoordinationSectionId = "guards" | "catalogs";

/** Tabs of the area. Statistics joins this list once it exists. */
const coordinationSections: ReadonlyArray<{ id: CoordinationSectionId; label: string }> = [
  { id: "guards", label: "Guardias" },
  { id: "catalogs", label: "Catálogos" },
];

// Panels stay mounted so a half-filled catalog form survives switching tabs.
const panelClass = "mt-3 data-[state=inactive]:hidden";

type FilterProps = {
  owners: readonly CoordinationOwnerOption[];
  search: CoordinationSearch;
  onSearchChange: (next: CoordinationSearch) => void;
};

/** Desktop filters above the list; every change applies at once. */
function FilterBar({ owners, search, onSearchChange }: FilterProps) {
  const activeCount = countActiveFilters(search);
  return (
    <div
      role="group"
      aria-label="Filtros de guardias"
      className="hidden rounded-lg border bg-card p-3 text-card-foreground md:block"
    >
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <EfaCoordinationFilterFields
          idPrefix="bar-filter"
          owners={owners}
          value={search}
          onChange={onSearchChange}
          layout="bar"
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto h-9"
          disabled={activeCount === 0}
          onClick={() => onSearchChange(clearCoordinationFilters(search))}
        >
          {activeCount ? `Limpiar filtros (${activeCount})` : "Limpiar filtros"}
        </Button>
      </div>
    </div>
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
          {activeCount ? `Filtros (${activeCount})` : "Filtros"}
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
 * The content of the "Coordinación EFA" area inside the shared coordination frame: guards and
 * catalogs as tabs, with the guard filters in a bar on desktop and in a drawer on phones.
 */
export function EfaCoordinationLayout({
  active,
  onSectionChange,
  owners,
  search,
  onSearchChange,
  meta,
  summary,
  guards,
  catalogs,
}: FilterProps & {
  active: CoordinationSectionId;
  onSectionChange: (next: CoordinationSectionId) => void;
  /** Short context next to the title, such as the visible guard count. */
  meta?: ReactNode;
  /** Shown above the filter bar in the guards tab. */
  summary: ReactNode;
  /** The filtered guard list. */
  guards: ReactNode;
  catalogs: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <header className="flex min-h-11 items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
          <h2 className="text-xl font-semibold">Coordinación EFA</h2>
          {meta && <p className="text-sm text-muted-foreground">{meta}</p>}
        </div>
        {active === "guards" && (
          <MobileFilters owners={owners} search={search} onSearchChange={onSearchChange} />
        )}
      </header>
      <Tabs value={active} onValueChange={(next) => onSectionChange(next as CoordinationSectionId)}>
        <TabsList className="h-auto flex-wrap">
          {coordinationSections.map((section) => (
            <TabsTrigger key={section.id} value={section.id} className="min-h-10">
              {section.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="guards" forceMount className={`${panelClass} space-y-4`}>
          {summary}
          <FilterBar owners={owners} search={search} onSearchChange={onSearchChange} />
          {guards}
        </TabsContent>
        <TabsContent value="catalogs" forceMount className={`${panelClass} space-y-6`}>
          {catalogs}
        </TabsContent>
      </Tabs>
    </div>
  );
}
