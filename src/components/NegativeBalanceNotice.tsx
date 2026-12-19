import { Button } from "@/components/ui/button";
import { formatHistoryHours } from "@/lib/compensatory-history-view";

/** Agents whose balance is below zero, with a shortcut to their history. */
export function NegativeBalanceNotice({
  staff,
  disabled,
  onSelect,
}: {
  staff: { id: string; name: string; balanceMinutes: number }[];
  disabled: boolean;
  onSelect: (staffId: string) => void;
}) {
  const negative = staff.filter((person) => person.balanceMinutes < 0);
  if (!negative.length) return null;
  return (
    <details className="mb-3 rounded-lg border bg-card text-sm" open={negative.length <= 3}>
      <summary className="min-h-11 cursor-pointer px-4 py-3 font-semibold">
        Agentes con saldo negativo: {negative.length}
      </summary>
      <ul className="divide-y border-t">
        {negative.map((person) => (
          <li key={person.id} className="flex flex-wrap items-center gap-x-3 px-4 py-1.5">
            <span className="min-w-0 flex-1">{person.name}</span>
            <span className="font-semibold tabular-nums text-destructive">
              {formatHistoryHours(person.balanceMinutes)}
            </span>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              disabled={disabled}
              aria-label={`Ver historial de ${person.name}`}
              onClick={() => onSelect(person.id)}
            >
              Ver historial
            </Button>
          </li>
        ))}
      </ul>
      <p className="border-t px-4 py-3 text-muted-foreground">
        Se compensa con las próximas horas que generen. Mientras tanto no se les pueden aprobar
        compensatorios nuevos.
      </p>
    </details>
  );
}
