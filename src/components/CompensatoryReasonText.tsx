import { describePeriodDetail, parsePeriodDetail } from "@/lib/compensatory-period-import";

/** Shows a period or ledger reason; an imported monthly breakdown is rendered as readable lines. */
export function CompensatoryReasonText({ reason }: { reason: string }) {
  const detail = parsePeriodDetail(reason);
  if (!detail) return <>{reason}</>;
  return (
    <>
      {describePeriodDetail(detail).map((line) => (
        <span key={line} className="block">
          {line}
        </span>
      ))}
    </>
  );
}
