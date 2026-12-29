import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
  failure,
  reportEmail,
  type HrReportView,
  type ReportEmailSource,
} from "@/lib/hr-novelties";
import { downloadHrReport, reopenHrReport, sendHrReport } from "@/lib/hr-novelties.functions";

function saveFile(buffer: ArrayBuffer, name: string) {
  const url = URL.createObjectURL(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const lastDownload = (report: HrReportView | null) =>
  report?.events.filter(({ action }) => action === "downloaded").at(-1) ?? null;

/** Actions over a report, with one shared busy state so two cannot overlap. */
export function useHrReport(onChanged: () => Promise<void>) {
  const download = useServerFn(downloadHrReport);
  const send = useServerFn(sendHrReport);
  const reopen = useServerFn(reopenHrReport);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function run(work: () => Promise<string>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setNotice(await work());
    } catch (cause) {
      setError(failure(cause));
    }
    setBusy(false);
  }

  return {
    busy,
    error,
    notice,
    download: (date: string, responsible: string) =>
      run(async () => {
        if (!responsible.trim()) throw new Error("Indica el responsable del área.");
        // Loaded first: a download is only recorded when the file can be built.
        const { createHrReportWorkbook, hrReportFileName } = await import("@/lib/hr-report-xlsx");
        const snapshot = await download({ data: { date, responsible } });
        saveFile(await createHrReportWorkbook(snapshot), hrReportFileName(date));
        await onChanged();
        return "Excel descargado.";
      }),
    send: (report: HrReportView) =>
      run(async () => {
        const downloadId = lastDownload(report)?.id;
        if (!downloadId) throw new Error("Descarga el Excel antes de marcarlo como enviado.");
        await send({ data: { date: report.date, downloadId } });
        await onChanged();
        return "Parte marcado como enviado.";
      }),
    reopen: (date: string) =>
      run(async () => {
        await reopen({ data: { date } });
        await onChanged();
        return "El parte volvió a quedar pendiente.";
      }),
    copy: (snapshot: ReportEmailSource) =>
      run(async () => {
        const { subject, body } = reportEmail(snapshot);
        try {
          await navigator.clipboard.writeText(`${subject}\n\n${body}`);
        } catch {
          throw new Error("No se pudo copiar. Selecciona el texto y cópialo a mano.");
        }
        return "Asunto y texto copiados.";
      }),
  };
}
