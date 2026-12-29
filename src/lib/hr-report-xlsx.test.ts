import { strFromU8, unzipSync } from "fflate";
import { expect, it } from "vitest";
import type { HrReportSnapshot } from "./hr-novelties";
import { createHrReportWorkbook, hrReportFileName } from "./hr-report-xlsx";

const snapshot: HrReportSnapshot = {
  date: "2026-12-28",
  area: "Enfermería",
  responsible: "Apellido Prueba",
  rows: [
    {
      noveltyId: "n1",
      name: "=1+1",
      dni: "11111111",
      date: "2026-12-28",
      article: "Art. 63, inc. j",
      observations: "Fallecimiento de familiar. Del 28/12 al 30/12",
    },
  ],
};

async function inspect(report: HrReportSnapshot) {
  const zip = unzipSync(new Uint8Array(await createHrReportWorkbook(report)));
  const strings = [
    ...strFromU8(zip["xl/sharedStrings.xml"]!).matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g),
  ].map(([, text]) => text!);
  const sheet = strFromU8(zip["xl/worksheets/sheet1.xml"]!);
  const cell = (address: string) => {
    const [, attributes, content] =
      sheet.match(new RegExp(`<c ([^>]*r="${address}"[^>]*?)(?:/>|>([\\s\\S]*?)</c>)`)) ?? [];
    const value = content?.match(/<v>([^<]*)<\/v>/)?.[1];
    if (value === undefined) return attributes === undefined ? undefined : null;
    return attributes!.includes('t="s"') ? strings[Number(value)] : Number(value);
  };
  return { sheet, cell, workbook: strFromU8(zip["xl/workbook.xml"]!) };
}

it("keeps the layout of the sheet HR receives", async () => {
  const { sheet, cell, workbook } = await inspect(snapshot);
  expect(workbook).toContain('name="PARTE DIARIO"');
  expect([cell("A1"), cell("B1")]).toEqual(["FECHA:", "28 dic. 2026"]);
  expect([cell("A2"), cell("B2")]).toEqual(["AREA/SECTOR:", "Enfermería"]);
  expect([cell("A3"), cell("B3")]).toEqual(["RESPONSABLE DEL AREA:", "Apellido Prueba"]);
  expect(cell("A4")).toBe("PARTE DIARIO");
  expect(["A5", "B5", "C5", "D5", "E5"].map(cell)).toEqual([
    "APELLIDO Y NOMBRE",
    "DNI",
    "FECHA",
    "ARTICULO",
    "OBSERVACIONES",
  ]);
  for (const range of ["B2:C2", "B3:C3", "A4:E4"]) expect(sheet).toContain(`ref="${range}"`);
});

it("writes names as text and dates and DNI as numbers", async () => {
  const { sheet, cell } = await inspect(snapshot);
  expect(["A6", "B6", "C6", "D6", "E6"].map(cell)).toEqual([
    "=1+1",
    11111111,
    46384,
    "Art. 63, inc. j",
    "Fallecimiento de familiar. Del 28/12 al 30/12",
  ]);
  expect(sheet).not.toContain("<f>");
});

it("leaves the same bordered lines and grows when there are more rows", async () => {
  const empty = await inspect(snapshot);
  expect(empty.cell("E53")).toBeNull();
  expect(empty.cell("A54")).toBeUndefined();
  const rows = Array.from({ length: 60 }, () => snapshot.rows[0]!);
  expect((await inspect({ ...snapshot, rows })).cell("B65")).toBe(11111111);
});

it("names the file by its day", () => {
  expect(hrReportFileName("2026-12-28")).toBe("parte-diario-enfermeria-2026-12-28.xlsx");
});
