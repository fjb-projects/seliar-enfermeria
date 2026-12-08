import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/accounts.functions", () => ({ createAccount: vi.fn() }));

import { AccountAdminForm } from "./AccountAdminForm";

describe("AccountAdminForm", () => {
  const html = renderToStaticMarkup(
    <AccountAdminForm
      onCreated={async () => {}}
      initialEmail="agente@example.test"
      emailHint="Es el correo cargado en la ficha."
    />,
  );
  it("prefills the stored email and says where it comes from", () => {
    expect(html).toContain('value="agente@example.test"');
    expect(html).toContain("Es el correo cargado en la ficha.");
  });
  it("never lets the browser fill in the administrator's own identity", () => {
    expect(html).not.toMatch(/autocomplete="(name|email)"/i);
  });
  it("stays flat: no card or repeated heading inside its container", () => {
    expect(html).not.toContain("Nueva cuenta de enfermería");
    expect(html).not.toContain("bg-card");
  });
});
