import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { listCompensatoryStaff } from "@/lib/compensatory-bank.functions";
import { listCompensatoryPeriods } from "@/lib/compensatory-period.functions";
import {
  compensatoryMonthNames,
  exportMonths,
  exportStaffIds,
  loadCompensatoryExport,
} from "@/lib/compensatory-export";
import { DEFAULT_EXCLUDED_REVISTA, revistaGroups, revistaKey } from "@/lib/compensatory-revista";

type ExportPanelStaff = {
  id: string;
  name: string;
  dni?: string;
  isActive?: boolean;
  employmentStatus?: string | null;
};

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function CompensatoryExportPanel({
  serviceDay,
  staff = [],
  initialAgentMode = "all",
  initialExcluded = DEFAULT_EXCLUDED_REVISTA,
  onBusyChange,
}: {
  serviceDay: string;
  staff?: ExportPanelStaff[];
  initialAgentMode?: "all" | "selected";
  initialExcluded?: string[];
  onBusyChange?: (busy: boolean) => void;
}) {
  const currentYear = Number(serviceDay.slice(0, 4));
  const [year, setYear] = useState(currentYear);
  const [mode, setMode] = useState<"to-date" | "selected">("to-date");
  const [selected, setSelected] = useState<number[]>([]);
  const [agentMode, setAgentMode] = useState(initialAgentMode);
  const [chosen, setChosen] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [excluded, setExcluded] = useState<string[]>(initialExcluded);
  const situations = useMemo(() => revistaGroups(staff), [staff]);
  const isIncluded = (group: { key: string; always: boolean }) =>
    group.always || !excluded.includes(group.key);
  const roster = useMemo(() => {
    const dropped = new Set(
      situations
        .filter((group) => !group.always && excluded.includes(group.key))
        .map((group) => group.key),
    );
    return staff
      .filter((person) => !dropped.has(revistaKey(person.employmentStatus)))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [staff, situations, excluded]);
  // Agents hidden by the criterion keep their mark but are neither counted nor exported.
  const picked = useMemo(() => {
    const eligible = new Set(roster.map((person) => person.id));
    return chosen.filter((id) => eligible.has(id));
  }, [chosen, roster]);
  const visible = useMemo(() => {
    const query = fold(search.trim());
    return query
      ? roster.filter((person) => fold(`${person.name} ${person.dni ?? ""}`).includes(query))
      : roster;
  }, [roster, search]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    onBusyChange?.(busy);
    return () => onBusyChange?.(false);
  }, [busy, onBusyChange]);

  async function download() {
    if (pending.current) return;
    setError("");
    setNotice("");
    let months: number[];
    let staffIds: string[] | null;
    try {
      months = exportMonths(year, mode, selected, serviceDay);
      staffIds = exportStaffIds(agentMode, picked);
    } catch (cause) {
      setError((cause as Error).message);
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      const report = await loadCompensatoryExport(
        year,
        months,
        { listStaff: listCompensatoryStaff, listPeriods: listCompensatoryPeriods },
        staffIds,
        excluded,
      );
      const { createCompensatoryWorkbook } = await import("@/lib/compensatory-export-xlsx");
      const buffer = await createCompensatoryWorkbook(report);
      if (!mounted.current) return;
      const url = URL.createObjectURL(
        new Blob([buffer], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      const complete = report.allStaff && report.excludedSituations.length === 0;
      const scope = complete
        ? ""
        : `-${report.rows.length}-${report.rows.length === 1 ? "agente" : "agentes"}`;
      anchor.download = `compensatorios-netos-${year}${months.length ? `-meses-${months.map((month) => String(month).padStart(2, "0")).join("-")}` : "-anual"}${scope}.xlsx`;
      document.body.appendChild(anchor);
      try {
        anchor.click();
      } finally {
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setNotice(
        `Archivo preparado: ${report.rows.length} agentes.${report.warnings.length ? " Hay consumos sin liquidar; revisa las notas al final de la planilla." : ""}`,
      );
    } catch (cause) {
      if (mounted.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "No se pudo generar el archivo. Inténtalo nuevamente.",
        );
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <div className="space-y-4 text-sm" aria-busy={busy}>
      <p>Exporta las horas netas por período y el total de los meses incluidos.</p>
      <fieldset disabled={busy} className="space-y-1">
        <legend className="mb-1 font-medium">Situación de revista</legend>
        <p className="text-muted-foreground">
          Desmarque las que no se exportan. Planta e interino se incluyen siempre. Los reemplazantes
          sin E. empiezan desmarcados porque no computan compensatorios.
        </p>
        {situations.map((group) => (
          <label
            key={group.key}
            className={`flex min-h-11 items-center gap-2 ${group.always ? "" : "cursor-pointer"}`}
          >
            <input
              type="checkbox"
              value={group.key}
              checked={isIncluded(group)}
              disabled={group.always}
              onChange={(event) =>
                setExcluded((previous) =>
                  event.target.checked
                    ? previous.filter((key) => key !== group.key)
                    : [...previous, group.key],
                )
              }
            />
            <span className="min-w-0">
              {group.label} ({group.count}){group.always ? " · siempre" : ""}
              {group.values.some((value) => value !== group.label) && (
                <span className="block break-words text-xs text-muted-foreground">
                  {group.values.join(", ")}
                </span>
              )}
            </span>
          </label>
        ))}
        <p role="status" className="text-muted-foreground">
          {roster.length} de {staff.length} agentes cumplen el criterio
        </p>
      </fieldset>
      <fieldset disabled={busy} className="space-y-1">
        <legend className="mb-1 font-medium">Agentes a exportar</legend>
        <label className="flex min-h-11 cursor-pointer items-center gap-2">
          <input
            type="radio"
            name="compensatory-export-agents"
            checked={agentMode === "all"}
            onChange={() => setAgentMode("all")}
          />
          Todos los agentes
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2">
          <input
            type="radio"
            name="compensatory-export-agents"
            checked={agentMode === "selected"}
            onChange={() => setAgentMode("selected")}
          />
          Seleccionar agentes
        </label>
      </fieldset>
      {agentMode === "selected" && (
        <fieldset disabled={busy} className="space-y-2">
          <legend className="sr-only">Agentes</legend>
          <input
            type="search"
            aria-label="Buscar agente"
            placeholder="Buscar agente por nombre o DNI"
            className="min-h-11 w-full rounded-md border bg-background px-3"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() =>
                setChosen((previous) => [
                  ...new Set([...previous, ...visible.map((person) => person.id)]),
                ])
              }
            >
              Marcar todos
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setChosen([])}
            >
              Ninguno
            </Button>
            <span role="status" className="text-muted-foreground">
              {picked.length} de {roster.length} agentes seleccionados
            </span>
          </div>
          <div className="max-h-60 overflow-y-auto rounded-md border p-2">
            {visible.length ? (
              visible.map((person) => (
                <label key={person.id} className="flex min-h-11 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={chosen.includes(person.id)}
                    onChange={(event) =>
                      setChosen((previous) =>
                        event.target.checked
                          ? [...previous, person.id]
                          : previous.filter((id) => id !== person.id),
                      )
                    }
                  />
                  <span>
                    {person.name}
                    {person.dni ? ` · ${person.dni}` : ""}
                    {person.isActive === false ? " (inactivo)" : ""}
                  </span>
                </label>
              ))
            ) : (
              <p className="text-muted-foreground">
                {roster.length
                  ? "Ningún agente coincide con la búsqueda."
                  : "No hay agentes cargados."}
              </p>
            )}
          </div>
        </fieldset>
      )}
      <div className="grid gap-1">
        <label className="font-medium" htmlFor="compensatory-export-year">
          Año
        </label>
        <select
          id="compensatory-export-year"
          className="min-h-11 rounded-md border bg-background px-3 font-normal"
          value={year}
          disabled={busy}
          onChange={(event) => {
            setYear(Number(event.target.value));
            setError("");
            setNotice("");
          }}
        >
          {Array.from({ length: currentYear - 2024 + 1 }, (_, index) => 2024 + index).map(
            (value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ),
          )}
        </select>
      </div>
      {year < 2026 ? (
        <p>2024 y 2025 se exportan como saldo neto anual, sin inventar un detalle mensual.</p>
      ) : (
        <>
          <fieldset disabled={busy} className="space-y-1">
            <legend className="mb-1 font-medium">Período a exportar</legend>
            <label className="flex min-h-11 cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="compensatory-export-mode"
                checked={mode === "to-date"}
                onChange={() => setMode("to-date")}
              />
              Extracto anual hasta el momento
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="compensatory-export-mode"
                checked={mode === "selected"}
                onChange={() => setMode("selected")}
              />
              Seleccionar meses
            </label>
          </fieldset>
          {mode === "selected" && (
            <fieldset disabled={busy} className="grid grid-cols-2 gap-x-3 sm:grid-cols-3">
              <legend className="mb-1 font-medium">Meses</legend>
              {compensatoryMonthNames.map((name, index) => (
                <label key={name} className="flex min-h-11 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selected.includes(index + 1)}
                    onChange={(event) =>
                      setSelected((previous) =>
                        event.target.checked
                          ? [...previous, index + 1]
                          : previous.filter((month) => month !== index + 1),
                      )
                    }
                  />
                  {name}
                </label>
              ))}
            </fieldset>
          )}
        </>
      )}
      <p className="text-muted-foreground">
        Los meses sin liquidación quedan vacíos, no en cero. El total suma los períodos con datos y
        no representa el saldo acumulado del banco. Las notas del archivo indican consumos sin
        liquidar.
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <Button
        type="button"
        className="min-h-11 w-full"
        disabled={busy}
        onClick={() => void download()}
      >
        {busy ? "Preparando archivo…" : "Descargar Excel (.xlsx)"}
      </Button>
    </div>
  );
}
