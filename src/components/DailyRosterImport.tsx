import { useMemo, useState, type ChangeEvent } from "react";
import { Check, Copy, ImageUp, Trash2 } from "lucide-react";
import { CompensatoryAgentInput } from "@/components/CompensatoryAgentInput";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  entryKindLabels,
  formatDay,
  isAbsence,
  staffOptions,
  type RosterDraft,
} from "@/lib/daily-roster-draft";
import { importIssues, readRosterImport, type ImportRow } from "@/lib/daily-roster-import";
import { buildImportPrompt } from "@/lib/daily-roster-import-prompt";
import type { RosterStaff } from "@/lib/daily-roster.server";

const step = "text-sm font-semibold";
const help = "text-sm text-muted-foreground";

/**
 * Loads a whole day from a photo of the official roster: the AI chat reads the photo with the
 * instructions given here, and its JSON is checked before it fills the editor. Nothing is saved.
 */
export function DailyRosterImport({
  date,
  staff,
  units,
  replacing,
  disabled,
  newKey,
  onApply,
}: {
  date: string;
  staff: RosterStaff[];
  units: string[];
  /** Rows the editor holds now, which the import replaces. */
  replacing: number;
  disabled: boolean;
  newKey: () => string;
  onApply: (rows: RosterDraft[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [review, setReview] = useState<{ day: number | null; rows: ImportRow[] } | null>(null);

  function reset(next: boolean) {
    setOpen(next);
    if (next) return;
    setAnswer("");
    setError("");
    setReview(null);
  }

  function read(text: string) {
    const result = readRosterImport(text, { staff, units, newKey });
    if (!result.ok) return setError(result.error);
    setError("");
    setReview({ day: result.day, rows: result.rows });
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const text = await file.text();
    setAnswer(text);
    read(text);
  }

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 gap-2"
          disabled={disabled}
          title="Carga el día desde la foto del parte, leída por un chat de IA."
        >
          <ImageUp aria-hidden="true" className="size-4" />
          Cargar desde imagen
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Cargar el {formatDay(date)} desde la foto del parte</DialogTitle>
          <DialogDescription>
            Un chat de IA lee la foto y la app revisa lo que devuelve. No se guarda nada hasta que
            guardes el parte.
          </DialogDescription>
        </DialogHeader>
        {review ? (
          <ImportReview
            date={date}
            day={review.day}
            rows={review.rows}
            staff={staff}
            replacing={replacing}
            onChange={(rows) => setReview({ ...review, rows })}
            onBack={() => setReview(null)}
            onApply={() => {
              onApply(review.rows.map(({ draft }) => draft));
              reset(false);
            }}
          />
        ) : (
          <ImportRead
            prompt={buildImportPrompt({ date, units })}
            answer={answer}
            error={error}
            onAnswer={setAnswer}
            onUpload={(event) => void upload(event)}
            onRead={() => read(answer)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ImportRead({
  prompt,
  answer,
  error,
  onAnswer,
  onUpload,
  onRead,
}: {
  prompt: string;
  answer: string;
  error: string;
  onAnswer: (value: string) => void;
  onUpload: (event: ChangeEvent<HTMLInputElement>) => void;
  onRead: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      // Without clipboard access the text stays at hand to select and copy.
      const box = document.getElementById("roster-import-prompt") as HTMLTextAreaElement | null;
      box?.closest("details")?.setAttribute("open", "");
      box?.select();
    }
  }

  return (
    <div className="space-y-5">
      <section aria-labelledby="roster-import-step-1" className="space-y-2">
        <h3 id="roster-import-step-1" className={step}>
          1. Pedile a la IA que lea la foto
        </h3>
        <p className={help}>
          Abrí un chat de IA (Claude, Gemini u otro), adjuntá la foto del parte y pegá estas
          instrucciones.
        </p>
        <Button
          type="button"
          variant="outline"
          // Same quiet outline as the rest of the roster page.
          className="min-h-11 gap-2 bg-background shadow-none hover:bg-accent"
          onClick={() => void copy()}
        >
          {copied ? (
            <Check aria-hidden="true" className="size-4" />
          ) : (
            <Copy aria-hidden="true" className="size-4" />
          )}
          {copied ? "Instrucciones copiadas" : "Copiar instrucciones"}
        </Button>
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-medium">
            Ver las instrucciones
          </summary>
          <label htmlFor="roster-import-prompt" className="sr-only">
            Instrucciones para la IA
          </label>
          <textarea
            id="roster-import-prompt"
            readOnly
            rows={12}
            className="w-full rounded-md border bg-muted/40 p-3 font-mono text-xs"
            value={prompt}
          />
        </details>
      </section>

      <section aria-labelledby="roster-import-step-2" className="space-y-2">
        <h3 id="roster-import-step-2" className={step}>
          2. Traé la respuesta
        </h3>
        <label htmlFor="roster-import-answer" className={help}>
          Pegá lo que respondió la IA, o subí el archivo .json si te lo dio.
        </label>
        <textarea
          id="roster-import-answer"
          rows={6}
          className="w-full rounded-md border bg-background p-3 font-mono text-xs"
          value={answer}
          onChange={(event) => onAnswer(event.currentTarget.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-md border px-3 text-sm font-medium hover:bg-accent focus-within:ring-2 focus-within:ring-ring">
            Subir archivo .json
            <input
              type="file"
              accept=".json,application/json,text/plain"
              className="sr-only"
              onChange={onUpload}
            />
          </label>
          <Button type="button" className="min-h-11" disabled={!answer.trim()} onClick={onRead}>
            Revisar
          </Button>
        </div>
      </section>
    </div>
  );
}

export function ImportReview({
  date,
  day,
  rows,
  staff,
  replacing,
  onChange,
  onBack,
  onApply,
}: {
  date: string;
  day: number | null;
  rows: ImportRow[];
  staff: RosterStaff[];
  replacing: number;
  onChange: (rows: ImportRow[]) => void;
  onBack: () => void;
  onApply: () => void;
}) {
  const issues = useMemo(() => importIssues(rows), [rows]);
  const pending = issues.filter((list) => list.length).length;
  const missing = rows.some(({ draft }) => !draft.staffId);
  const otherDay = day !== null && day !== Number(date.slice(8, 10));

  const update = (key: string, changes: Partial<ImportRow>) =>
    onChange(rows.map((row) => (row.draft.key === key ? { ...row, ...changes } : row)));

  return (
    <section aria-labelledby="roster-import-step-3" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="roster-import-step-3" className={step}>
          3. Revisá y pasalo al parte
        </h3>
        <p className={help}>
          {rows.length} {rows.length === 1 ? "fila" : "filas"}
          {pending ? ` · ${pending} para revisar` : " · todo en orden"}
        </p>
      </div>
      {otherDay && (
        <p
          role="alert"
          className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          La respuesta es del día {day} y estás cargando el {formatDay(date)}. Revisá que sea la
          foto correcta.
        </p>
      )}
      <ol className="divide-y rounded-lg border">
        {rows.map((row, index) => {
          const { draft } = row;
          const rowIssues = issues[index] ?? [];
          return (
            <li key={draft.key} className="grid gap-2 p-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
              <div className="text-sm">
                <p className="font-medium">{draft.unit || "Sin móvil"}</p>
                <p className="whitespace-nowrap text-muted-foreground">
                  {entryKindLabels[draft.kind]}
                  {!isAbsence(draft.kind) && ` · ${draft.start || "—"} a ${draft.end || "—"}`}
                </p>
              </div>
              <div className="min-w-0 space-y-1">
                <CompensatoryAgentInput
                  id={`${draft.key}-import-staff`}
                  label={`Agente (en la hoja: ${row.written})`}
                  value={draft.staffId}
                  options={staffOptions(staff, [], row.candidates)}
                  onSelect={(staffId) =>
                    update(draft.key, { draft: { ...draft, staffId: staffId ?? "" } })
                  }
                />
                {row.text && row.text !== row.written && (
                  <p className="text-xs text-muted-foreground">Celda: {row.text}</p>
                )}
                {rowIssues.length > 0 && (
                  <ul className="space-y-0.5 text-sm text-amber-800">
                    {rowIssues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 self-start"
                aria-label={`Quitar la fila de ${row.written}`}
                onClick={() => onChange(rows.filter((item) => item.draft.key !== draft.key))}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </Button>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className={`${help} mr-auto`}>
          {missing
            ? "Elegí el agente en las filas marcadas."
            : replacing
              ? `${replacing === 1 ? "Reemplaza la fila que hay" : `Reemplaza las ${replacing} filas que hay`} ahora en el parte. Después guardalo como siempre.`
              : "Después de pasarlo, guardá el parte como siempre."}
        </p>
        <Button type="button" variant="ghost" className="min-h-11" onClick={onBack}>
          Volver
        </Button>
        <Button
          type="button"
          className="min-h-11"
          disabled={missing || !rows.length}
          onClick={onApply}
        >
          Pasar al parte
        </Button>
      </div>
    </section>
  );
}
