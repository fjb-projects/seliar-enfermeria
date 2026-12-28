import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CoordinationAdminLayout } from "./CoordinationAdminLayout";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: { children: unknown; to: string }) => (
    <a href={to} {...props}>
      {children as never}
    </a>
  ),
}));

describe("coordination admin layout", () => {
  it("groups admin links and exposes collapse and mobile navigation", () => {
    const html = renderToStaticMarkup(
      <CoordinationAdminLayout active="compensatorios">
        <p>Content</p>
      </CoordinationAdminLayout>,
    );
    expect(html).toContain("Usuarios y accesos");
    expect(html).toContain("Compensatorios");
    expect(html).toContain("Coordinación EFA");
    expect(html).toContain('aria-label="Contraer o expandir el panel lateral"');
    expect(html).toContain("Navegación de coordinación");
    expect(html).toContain("Coordinación");
    expect(html).not.toContain("Secciones");
    expect(html).not.toContain("Panel");
    expect(html).toContain("sticky");
    expect(html).toContain("calc(100svh");
    expect(html).toContain("Content");
  });

  it("marks users as the current section without losing the other tools", () => {
    const html = renderToStaticMarkup(
      <CoordinationAdminLayout active="users">
        <p>Accounts</p>
      </CoordinationAdminLayout>,
    );
    expect(html).toMatch(/href="\/admin-usuarios"[^>]*aria-current="page"/);
    expect(html).toContain('href="/coordinacion/compensatorios"');
    expect(html).toContain('href="/coordinacion-efa"');
    expect(html).toContain("Accounts");
  });

  it("marks the daily roster as the current section", () => {
    const html = renderToStaticMarkup(
      <CoordinationAdminLayout active="parte-diario">
        <p>Roster</p>
      </CoordinationAdminLayout>,
    );
    expect(html).toMatch(/href="\/coordinacion\/parte-diario"[^>]*aria-current="page"/);
  });

  it("marks the EFA entry as the current section", () => {
    const html = renderToStaticMarkup(
      <CoordinationAdminLayout active="efa">
        <p>Guards</p>
      </CoordinationAdminLayout>,
    );
    expect(html).toMatch(/href="\/coordinacion-efa"[^>]*aria-current="page"/);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  });

  it("shows how many requests await a decision, and nothing when there are none", () => {
    const html = renderToStaticMarkup(
      <CoordinationAdminLayout
        active="compensatorios"
        pendingDecisions={{ compensatorios: 5, "cambios-guardia": 0 }}
      >
        <p>Content</p>
      </CoordinationAdminLayout>,
    );
    expect(html).toContain('aria-label="Compensatorios, 5 pendientes"');
    expect(html).toMatch(/data-pending-count="compensatorios"[^>]*>5</);
    expect(html).toContain('aria-label="Cambios de guardia"');
    expect(html).not.toContain('data-pending-count="cambios-guardia"');
    expect(html).toContain('aria-label="Abrir navegación de coordinación, 5 pendientes"');
  });

  it("adds both queues on the mobile navigation button", () => {
    const html = renderToStaticMarkup(
      <CoordinationAdminLayout
        active="users"
        pendingDecisions={{ compensatorios: 1, "cambios-guardia": 2 }}
      >
        <p>Content</p>
      </CoordinationAdminLayout>,
    );
    expect(html).toContain('aria-label="Compensatorios, 1 pendiente"');
    expect(html).toContain('aria-label="Cambios de guardia, 2 pendientes"');
    expect(html).toContain('aria-label="Abrir navegación de coordinación, 3 pendientes"');
  });
});
