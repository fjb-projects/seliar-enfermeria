import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { baseLocationInput, mapsDirectionsUrl, parseCoordinatePair } from "@/lib/efa-base-location";
import { getEfaBaseLocation, saveEfaBaseLocation } from "@/lib/efa-base-locations.functions";

const fields = [
  { name: "address", label: "Dirección" },
  { name: "latitude", label: "Latitud" },
  { name: "longitude", label: "Longitud" },
] as const;
type LocationDraft = Record<(typeof fields)[number]["name"], string>;
type SavedLocation = Awaited<ReturnType<typeof getEfaBaseLocation>>;

const toDraft = (location: SavedLocation): LocationDraft => ({
  address: location.address ?? "",
  latitude: location.latitude?.toString() ?? "",
  longitude: location.longitude?.toString() ?? "",
});

function coordinate(raw: string) {
  const value = raw.trim().replace(",", ".");
  return value === "" ? null : Number(value);
}

export function AdminBaseLocationEditor({
  baseId,
  baseName,
}: {
  baseId: string;
  baseName: string;
}) {
  const read = useServerFn(getEfaBaseLocation);
  const write = useServerFn(saveEfaBaseLocation);
  const [open, setOpen] = useState(false);
  const [location, setLocation] = useState<SavedLocation | null>(null);
  const [draft, setDraft] = useState<LocationDraft>({ address: "", latitude: "", longitude: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const editorId = `base-location-${baseId}`;
  const latitude = coordinate(draft.latitude);
  const longitude = coordinate(draft.longitude);
  const preview = mapsDirectionsUrl(latitude, longitude);

  async function loadLocation() {
    setOpen(true);
    setLocation(null);
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const current = await read({ data: { baseId } });
      setLocation(current);
      setDraft(toDraft(current));
    } catch (cause) {
      console.error("Location load failed", cause);
      setError("No se pudo cargar la ubicación. Vuelve a intentarlo.");
    } finally {
      setBusy(false);
    }
  }

  async function save(published: boolean) {
    if (!location || busy) return;
    setError("");
    setMessage("");
    const parsed = baseLocationInput.safeParse({
      baseId,
      expectedLocationVersion: location.locationVersion,
      address: draft.address.trim() || null,
      latitude,
      longitude,
      published,
    });
    if (!parsed.success) {
      setError("Revisa la dirección y las coordenadas. Carga ambas coordenadas o ninguna.");
      return;
    }
    setBusy(true);
    try {
      const current = await write({ data: parsed.data });
      setLocation(current);
      setDraft(toDraft(current));
      setMessage(published ? "Ubicación publicada." : "Ubicación guardada sin publicar.");
    } catch (cause) {
      console.error("Location save failed", cause);
      setError(
        "No se pudo guardar. Verifica tu sesión y vuelve a abrir la ubicación para actualizarla.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sm:col-span-full">
      <Button
        type="button"
        variant="outline"
        aria-expanded={open}
        aria-controls={editorId}
        aria-label={`${open ? "Cerrar ubicación" : "Editar ubicación"}: ${baseName}`}
        disabled={busy}
        className="min-h-11"
        onClick={() => (open ? setOpen(false) : void loadLocation())}
      >
        {open ? "Cerrar ubicación" : "Editar ubicación"}
      </Button>
      {open && (
        <section id={editorId} aria-label={`Ubicación de ${baseName}`} className="mt-3 space-y-3">
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
          {!location && busy && <p role="status">Cargando ubicación…</p>}
          {!location && error && (
            <Button type="button" variant="outline" onClick={() => void loadLocation()}>
              Reintentar
            </Button>
          )}
          {location && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void save(false);
              }}
            >
              <p className="text-sm text-muted-foreground">
                {location.published ? "Ubicación publicada." : "Ubicación sin publicar."} Verifica
                las coordenadas de la entrada. Guardar sin publicar oculta esta ubicación de Postas
                sanitarias.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {fields.map(({ name, label }) => (
                  <div
                    key={name}
                    className={name === "address" ? "space-y-1 sm:col-span-2" : "space-y-1"}
                  >
                    <Label htmlFor={`${editorId}-${name}`}>{label}</Label>
                    <Input
                      id={`${editorId}-${name}`}
                      value={draft[name]}
                      inputMode={name === "address" ? "text" : "decimal"}
                      maxLength={name === "address" ? 240 : 32}
                      disabled={busy}
                      onChange={(event) => {
                        const value = event.target.value;
                        const pair = name === "address" ? null : parseCoordinatePair(value);
                        setDraft((current) =>
                          pair ? { ...current, ...pair } : { ...current, [name]: value },
                        );
                      }}
                    />
                  </div>
                ))}
              </div>
              {preview && (
                <a
                  className="inline-flex min-h-11 items-center text-sm font-semibold underline"
                  href={preview}
                  target="_blank"
                  rel="noreferrer"
                >
                  Comprobar en Google Maps
                </a>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="outline" disabled={busy} className="min-h-11">
                  Guardar sin publicar
                </Button>
                <Button
                  type="button"
                  disabled={busy}
                  className="min-h-11"
                  onClick={() => void save(true)}
                >
                  Publicar ubicación
                </Button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
