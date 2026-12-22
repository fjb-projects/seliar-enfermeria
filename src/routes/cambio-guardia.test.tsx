import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-start")>()),
  useServerFn: (serverFn: unknown) => serverFn,
}));

import { ShiftChangeGoogleForm } from "@/components/ShiftChangeGoogleForm";
import { CambioGuardia } from "./cambio-guardia";

describe("public shift change route", () => {
  it("offers the database-backed form instead of the Google one", () => {
    const html = renderToStaticMarkup(<CambioGuardia />);
    expect(html).toContain("Iniciar solicitud");
    expect(html).not.toContain('id="requester-name"');
  });
  it("keeps the Google Forms request form available for a rollback", () => {
    expect(renderToStaticMarkup(<ShiftChangeGoogleForm />)).toContain('id="requester-name"');
  });
});
