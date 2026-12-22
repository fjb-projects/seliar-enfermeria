import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-start")>()),
  useServerFn: (serverFn: unknown) => serverFn,
}));

import { CompensatoryGoogleForm } from "@/components/CompensatoryGoogleForm";
import { Compensatorio } from "./compensatorio";

describe("public compensatory route", () => {
  it("preserves the complete Article 68 information and offers the database-backed form", () => {
    const html = renderToStaticMarkup(<Compensatorio />);

    expect(html).toContain("ARTÍCULO 68°.");
    expect(html).toContain("hasta 90 días");
    expect(html).toContain("prorrogarse su autorización por más de 48 horas");
    expect(html).toContain("Iniciar solicitud");
  });

  it("does not mount the paused Google Forms request form", () => {
    const html = renderToStaticMarkup(<Compensatorio />);

    expect(html).not.toContain('id="compensatory-name"');
    expect(html).not.toContain('id="compensatory-email"');
  });

  it("keeps the Google Forms request form available for a rollback", () => {
    const html = renderToStaticMarkup(<CompensatoryGoogleForm />);

    expect(html).toContain("ARTÍCULO 68°.");
    expect(html).toContain('id="compensatory-name"');
    expect(html).toContain('id="compensatory-email"');
  });
});
