import writeXlsxFile, { type Cell, type SheetData } from "write-excel-file/browser";
import { dayAndMonth, type HrReportSnapshot } from "./hr-novelties";

const COLUMNS = ["APELLIDO Y NOMBRE", "DNI", "FECHA", "ARTICULO", "OBSERVACIONES"];
const WIDTHS = [23.14, 21.71, 23.86, 23.29, 58.71];
/** The original sheet has bordered lines from row 6 to 53. */
const LINES = 48;

const border = { borderStyle: "thin", borderColor: "#000000" } as const;
/** Excel's day number, so the date does not depend on the time zone of the computer. */
const excelDay = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000 + 25_569;

/** The sheet HR already receives, filled in. */
export async function createHrReportWorkbook({ date, area, responsible, rows }: HrReportSnapshot) {
  const text = (value: string): Cell => ({ value, type: String });
  const data: SheetData = [
    [text("FECHA:"), text(`${dayAndMonth(date)} ${date.slice(0, 4)}`)],
    [text("AREA/SECTOR:"), { ...border, value: area, type: String, columnSpan: 2 }],
    [text("RESPONSABLE DEL AREA:"), { ...border, value: responsible, type: String, columnSpan: 2 }],
    [
      {
        ...border,
        value: "PARTE DIARIO",
        type: String,
        columnSpan: COLUMNS.length,
        align: "center",
        backgroundColor: "#C6EFCE",
        textColor: "#006100",
      },
    ],
    COLUMNS.map((value): Cell => ({ ...border, value, type: String, align: "center" })),
    ...rows.map((row): Cell[] => [
      { ...border, value: row.name, type: String, wrap: true },
      { ...border, value: Number(row.dni), type: Number, format: "0", align: "left" },
      { ...border, value: excelDay(row.date), type: Number, format: "d-mmm", align: "left" },
      { ...border, value: row.article, type: String, wrap: true },
      { ...border, value: row.observations, type: String, wrap: true },
    ]),
    ...Array.from({ length: Math.max(0, LINES - rows.length) }, () =>
      COLUMNS.map((): Cell => ({ ...border, type: String })),
    ),
  ];
  const blob = await writeXlsxFile(
    data,
    {
      sheet: "PARTE DIARIO",
      columns: WIDTHS.map((width) => ({ width })),
    },
    { fontFamily: "Calibri", fontSize: 11 },
  ).toBlob();
  return blob.arrayBuffer();
}

export const hrReportFileName = (date: string) => `parte-diario-enfermeria-${date}.xlsx`;
