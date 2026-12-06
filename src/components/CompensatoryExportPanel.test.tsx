import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CompensatoryExportPanel } from "./CompensatoryExportPanel";

describe("CompensatoryExportPanel", () => {
  it("offers an annual-to-date extract, month selection and an Excel download for all staff", () => {
    const html = renderToStaticMarkup(<CompensatoryExportPanel serviceDay="2026-11-11" />);
    expect(html).toContain("Extracto anual hasta el momento");
    expect(html).toContain("Seleccionar meses");
    expect(html).toContain("Descargar Excel (.xlsx)");
    expect(html).toContain("Todos los agentes");
    expect(html).toContain("horas netas");
    expect(html).toContain("2024");
    expect(html).toContain("2025");
    expect(html).toContain("2026");
    expect(html).toContain("sin liquidación");
  });

  it("lets coordination export all agents or pick one or several, with all and none shortcuts", () => {
    const html = renderToStaticMarkup(
      <CompensatoryExportPanel
        serviceDay="2026-11-11"
        staff={[
          { id: "b", name: "ZETA ANA", dni: "22222222" },
          { id: "a", name: "ÁLVAREZ JUAN", dni: "11111111" },
        ]}
        initialAgentMode="selected"
      />,
    );
    expect(html).toContain("Agentes a exportar");
    expect(html).toContain("Todos los agentes");
    expect(html).toContain("Seleccionar agentes");
    expect(html).toContain("Buscar agente");
    expect(html).toContain("Marcar todos");
    expect(html).toContain("Ninguno");
    expect(html).toContain("0 de 2 agentes seleccionados");
    expect(html.indexOf("ÁLVAREZ JUAN")).toBeLessThan(html.indexOf("ZETA ANA"));
  });

  it("includes or excludes each situación de revista, with planta and interino always included", () => {
    const html = renderToStaticMarkup(
      <CompensatoryExportPanel
        serviceDay="2026-11-11"
        staff={[
          { id: "a", name: "ANA TITULAR", employmentStatus: "TITULAR" },
          { id: "b", name: "BEA INTERINA", employmentStatus: "INTERINO" },
          { id: "c", name: "CARO REEMPLAZO", employmentStatus: "REEMPLAZO E.94" },
          { id: "d", name: "DORA REEMPLAZANTE", employmentStatus: "REEMPLAZANTE" },
        ]}
        initialAgentMode="selected"
      />,
    );
    const input = (key: string) => html.match(new RegExp(`<input[^>]*value="${key}"[^>]*>`))![0];
    expect(html).toContain("Situación de revista");
    for (const key of ["planta", "interino"]) {
      expect(input(key)).toContain('checked=""');
      expect(input(key)).toContain('disabled=""');
    }
    expect(input("reemplazante-cargo")).toContain('checked=""');
    expect(input("reemplazante-cargo")).not.toContain('disabled=""');
    expect(input("reemplazante")).not.toContain('checked=""');
    expect(input("reemplazante")).not.toContain('disabled=""');
    expect(html).toContain("CARO REEMPLAZO");
    expect(html).not.toContain("DORA REEMPLAZANTE");
    expect(html).toContain("0 de 3 agentes seleccionados");
    expect(html).toContain("3 de 4 agentes cumplen el criterio");
  });
});
