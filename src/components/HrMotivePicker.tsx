import { useServerFn } from "@tanstack/react-start";
import { Info, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { addHrMotive } from "@/lib/hr-novelties.functions";
import {
  HR_CATALOG,
  HR_DECREE_URL,
  motiveReference,
  searchMotives,
  type HrCatalogMotive,
  type HrMotive,
} from "@/lib/hr-novelty-catalog";
import { failure } from "@/lib/hr-novelties";

type PickableMotive = HrMotive & Partial<Pick<HrCatalogMotive, "keywords" | "points">>;

function NewMotiveForm({
  initialName,
  onCreated,
  onCancel,
}: {
  initialName: string;
  onCreated: (motive: HrMotive) => void;
  onCancel: () => void;
}) {
  const add = useServerFn(addHrMotive);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // The picker lives inside the novelty form tree; do not submit that one too.
    event.stopPropagation();
    const values = new FormData(event.currentTarget);
    const text = (name: string) => String(values.get(name) ?? "").trim();
    if (!text("name")) return setError("Escribe el nombre del motivo.");
    if (text("clause") && !text("article")) return setError("El inciso necesita un artículo.");
    setSaving(true);
    setError("");
    try {
      onCreated(
        await add({
          data: {
            name: text("name"),
            article: text("article") || null,
            clause: text("clause") || null,
          },
        }),
      );
    } catch (cause) {
      setError(failure(cause));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 text-sm">
      <label className="block space-y-1">
        <span className="font-medium">Nombre</span>
        <Input name="name" defaultValue={initialName} maxLength={120} className="min-h-11" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="font-medium">Artículo (opcional)</span>
          <Input name="article" maxLength={10} className="min-h-11" />
        </label>
        <label className="space-y-1">
          <span className="font-medium">Inciso (opcional)</span>
          <Input name="clause" maxLength={5} className="min-h-11" />
        </label>
      </div>
      <p className="text-muted-foreground">Queda guardado para usarlo con otros agentes.</p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving} className="min-h-11">
          {saving ? "Guardando…" : "Guardar y usar"}
        </Button>
        <Button type="button" variant="ghost" className="min-h-11" onClick={onCancel}>
          Volver a la búsqueda
        </Button>
      </div>
    </form>
  );
}

/** Finds a motive by everyday words or article number, explains it, or adds a missing one. */
export function HrMotivePicker({
  custom,
  onSelect,
  onCreated,
}: {
  custom: readonly HrMotive[];
  onSelect: (motive: HrMotive) => void;
  onCreated: (motive: HrMotive) => void;
}) {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<PickableMotive | null>(null);
  const motives: PickableMotive[] = [...custom, ...HR_CATALOG];
  const results = searchMotives(motives, query);
  const name = query.trim();

  if (creating)
    return (
      <NewMotiveForm initialName={name} onCreated={onCreated} onCancel={() => setCreating(false)} />
    );
  return (
    <div className="space-y-3 text-sm">
      <label className="block space-y-1">
        <span className="font-medium">Buscar por palabra o artículo</span>
        <Input
          type="search"
          autoFocus
          value={query}
          placeholder="Por ejemplo: examen, mudanza o 63 j"
          className="min-h-11"
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </label>
      <p role="status" className="sr-only">
        {results.length === 1 ? "1 motivo" : `${results.length} motivos`}
      </p>
      {results.length > 0 && (
        <ul className="divide-y">
          {results.map((motive) => (
            <li key={motive.key} className="flex items-center gap-1">
              <button
                type="button"
                className="min-h-14 min-w-0 flex-1 rounded-md px-2 py-2 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onSelect(motive)}
              >
                <span className="block font-semibold">{motive.name}</span>
                <span className="block text-muted-foreground">
                  {motiveReference(motive) ?? "Sin artículo"}
                </span>
              </button>
              {motive.points && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0"
                  aria-label={`Qué dice: ${motive.name}`}
                  onClick={() => setDetail(motive)}
                >
                  <Info aria-hidden="true" className="size-5" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!results.length && <p>No encontramos ese motivo. Prueba con otra palabra o créalo.</p>}
      <div className="space-y-2 pt-2">
        {results.length > 0 && <p className="text-muted-foreground">¿No está el que necesitas?</p>}
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full whitespace-normal bg-card"
          onClick={() => setCreating(true)}
        >
          <Plus aria-hidden="true" />
          {name ? `Crear “${name}”` : "Crear un motivo"}
        </Button>
      </div>

      <Sheet open={!!detail} onOpenChange={(open) => !open && setDetail(null)}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[85svh] max-w-lg space-y-4 overflow-y-auto rounded-t-xl"
        >
          {detail && (
            <>
              <SheetHeader className="pr-8 text-left">
                <SheetTitle>{detail.name}</SheetTitle>
                <SheetDescription>
                  {motiveReference(detail)
                    ? `${motiveReference(detail)} · Decreto 1919/89`
                    : "Sin artículo"}
                </SheetDescription>
              </SheetHeader>
              <ul className="list-disc space-y-1.5 pl-5 text-sm">
                {detail.points?.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              {detail.article && (
                <p className="text-sm text-muted-foreground">
                  Es un resumen.{" "}
                  <a
                    href={HR_DECREE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
                  >
                    Ver el decreto completo
                  </a>
                </p>
              )}
              <Button type="button" className="min-h-11 w-full" onClick={() => onSelect(detail)}>
                Usar este motivo
              </Button>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
